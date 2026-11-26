require('dotenv').config(); // Ensure this is at the top

console.log('Loaded Environment Variables:', {
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: process.env.SMTP_PORT,
  SMTP_SECURE: process.env.SMTP_SECURE,
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
});

console.log('DOTENV LOADED:', process.env.DOT_ENV);
console.log('MAPBOX_TOKEN:', process.env.MAPBOX_TOKEN);
console.log('REACT_APP_MAPBOX_TOKEN:', process.env.REACT_APP_MAPBOX_TOKEN);

console.log(process.env.DATABASE_HOST, process.env.DATABASE_USER, process.env.DATABASE_NAME, process.env.DATABASE_PASS);

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const cors = require('cors');
const bodyParser = require('body-parser');
const { Pool } = require('pg');
const session = require('express-session');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const pgSession = require('connect-pg-simple')(session);
const mbxGeocoding = require('@mapbox/mapbox-sdk/services/geocoding');
const nodemailer = require('nodemailer');
const port = 5002;

// ----- Environment flag -----
// APP_ENV=development (local .env): email verification OFF (new accounts are verified immediately,
// the verify link is printed in this terminal instead of emailed), and the React dev site on
// localhost:3000 may call this server with its login cookie.
// Anything else, or not set: live mode, email verification ON.
const APP_ENV = (process.env.APP_ENV || 'production').trim().toLowerCase();
const IS_DEV = APP_ENV === 'development';
const SITE_URL = IS_DEV ? `http://localhost:${port}` : 'https://pilot.need-fulfillment.org';
console.log(`Mode: ${IS_DEV ? 'development (email verification OFF)' : 'live (email verification ON)'}`);

const app = express();

const secretKey = crypto.randomBytes(64).toString('hex');
const geocodingClient = mbxGeocoding({ accessToken: process.env.MAPBOX_TOKEN || '' });

const pool = new Pool({
  user: process.env.DATABASE_USER,
  host: process.env.DATABASE_HOST,
  database: process.env.DATABASE_NAME,
  password: process.env.DATABASE_PASS,
  port: 5432,
});

// Use the generated secret key in session setup with PostgreSQL store
app.use(session({
  store: new pgSession({
    pool: pool, // Connection pool
    tableName: 'session' // Table to store sessions
  }),
  secret: secretKey,
  resave: false,
  saveUninitialized: false, // Only save the session if it has been modified
  cookie: { secure: false } // Set to true if using HTTPS
}));
// Test the database connection
pool.connect((err, client, release) => {
  if (err) {
    return console.error('Error acquiring client', err.stack);
  }
  console.log('Connected to the database');
  release();
});

// Development: the React dev site (localhost:3000) is a different address, so allow it to send its
// login cookie. Live: the site and the API share one address, so no special CORS setup is needed.
app.use(IS_DEV ? cors({ origin: 'http://localhost:3000', credentials: true }) : cors());
app.use(bodyParser.json());

app.use((req, res, next) => {
  console.log('Session user:', req.session.userId);
  next();
});

// Configure nodemailer transporter with SMTP
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  logger: true, // Enable logging
  debug: true,
});

console.log('SMTP Configuration:', {
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: process.env.SMTP_SECURE,
  user: process.env.SMTP_USER,
});

// Function to send verification email
async function sendVerificationEmail(email, firstName, verificationLink) {
  const mailOptions = {
    from: '"Need Fulfillment" <verify@need-fulfillment.org>',
    to: email,
    subject: 'Verify Your Email Address',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #ddd; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #2c2e43; padding: 20px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 24px;">Need Fulfillment</h1>
        </div>
        <div style="padding: 20px;">
          <p style="font-size: 16px; color: #333;">Hi ${firstName},</p>
          <p style="font-size: 16px; color: #333;">Thank you for registering with <strong>Need Fulfillment</strong>. Please verify your email address by clicking the link below:</p>
          <div style="text-align: center; margin: 20px 0;">
            <a href="${verificationLink}" style="background-color: #007bff; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 5px; font-size: 16px;">Verify Email</a>
          </div>
          <p style="font-size: 14px; color: #666;">If you did not register for Need Fulfillment, please ignore this email.</p>
        </div>
        <div style="background-color: #f8f9fa; padding: 10px; text-align: center; font-size: 12px; color: #666;">
          &copy; ${new Date().getFullYear()} Need Fulfillment. All rights reserved.
        </div>
      </div>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('Verification email sent successfully:', info.messageId);
  } catch (error) {
    console.error('Error sending verification email:', error);
  }
}

// Example usage:
/*
sendVerificationEmail(
  'user@example.com', 
  'Stephanie', 
  'https://localhost:3000/verify?token=abc123'
);*/

// Route to fetch need points from the database
app.get('/api/get-need-data', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT UN.N_ID as n_id, U.U_ID as userId, U.U_FirstName || ' ' || U.U_LastName AS name, N.N_Title AS need, UN_Description as details, UN.UN_GeoLocation, UN.UN_PostedDate as posteddate
      FROM UN_UserNeedsLnk UN
      JOIN U_Users U ON UN.U_ID = U.U_ID
      JOIN N_Needs N ON UN.N_ID = N.N_ID
      WHERE UN.UN_Fulfilled = FALSE;
    `);
    // Convert the result to GeoJSON format
    const geoJson = {
      type: 'FeatureCollection',
      features: result.rows.map(row => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: row.un_geolocation.split(',').reverse().map(Number),
        },
        properties: {
          n_id: row.n_id,
          userId: row.userid,
          name: row.name,
          need: row.need,
          details: row.details,
          posteddate: `${new Date(row.posteddate).toLocaleDateString()} ${new Date(row.posteddate).toLocaleTimeString()}`,
        },
      })),
    };

    res.json(geoJson);
  } catch (error) {
    console.error('Error fetching needs data from the database:', error);
    res.status(500).json({ error: 'Failed to fetch need data from the database' });
  }
});

// Route to handle user registration
// Helper function for user registration
async function registerUser(userData) {
  const {
    U_Email,
    U_Password,
    U_FirstName,
    U_LastName,
    U_City,
    U_State,
    U_Zip,
    U_HasNeedsNow,
    U_RegistrationDate,
  } = userData;

  // U_Active = email verified. Set here, never taken from the browser: verified immediately in
  // development; on live it stays false until the user clicks the link in the verification email.
  const U_Active = IS_DEV;

  // Never store the plain password: save a one-way bcrypt hash (login compares against it)
  const passwordHash = await bcrypt.hash(U_Password, 10);

  const result = await pool.query(
    `INSERT INTO U_Users
      (U_Email, U_Password, U_FirstName, U_LastName, U_City, U_State, U_Zip, U_HasNeedsNow, U_RegistrationDate, U_Active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING U_ID;`,
    [
      U_Email,
      passwordHash,
      U_FirstName,
      U_LastName,
      U_City,
      U_State,
      U_Zip,
      U_HasNeedsNow,
      U_RegistrationDate,
      U_Active,
    ]
  );

  return result.rows[0].u_id;
}

// =====================================================================
// Nonprofit verification
// Protocol (same as Givebutter/Candid/Benevity): the user types the EIN, confirms they are an
// authorized representative, the EIN is checked against IRS records (via ProPublica), and proof of
// affiliation is either an email on the organization's website domain or an uploaded IRS letter.
// Every nonprofit is "pending" (hidden from the map) until an admin approves it.
// =====================================================================

const ADMIN_EMAIL = 'info@need-fulfillment.org';

// Uploaded IRS letters are stored privately here (not in /public) and only admins can view them
const UPLOAD_DIR = path.join(__dirname, 'uploads', 'nonprofit-docs');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const ALLOWED_DOC_TYPES = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };

const irsLetterUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) =>
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ALLOWED_DOC_TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    ALLOWED_DOC_TYPES[file.mimetype] ? cb(null, true) : cb(new Error('INVALID_FILE_TYPE')),
});

// Accepts a form with an optional "irsLetter" file; turns upload problems into clear 400 messages
function acceptIrsLetter(req, res, next) {
  irsLetterUpload.single('irsLetter')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).send('The IRS letter must be 10 MB or smaller.');
    if (err.message === 'INVALID_FILE_TYPE') return res.status(400).send('The IRS letter must be a PDF, JPG or PNG file.');
    console.error('Upload error:', err);
    return res.status(400).send('Could not upload the file. Please try again.');
  });
}

function removeUploadedFile(filePath) {
  if (filePath) fs.unlink(filePath, () => {});
}

// Form fields arrive as text when a file is attached, so accept "true" as well as true
const isTrue = (value) => value === true || value === 'true';

// Personal email providers can never prove a connection to an organization
const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'hotmail.com', 'outlook.com', 'live.com',
  'msn.com', 'aol.com', 'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me', 'gmx.com',
  'mail.com', 'zoho.com', 'yandex.com', 'comcast.net', 'att.net', 'verizon.net', 'charter.net',
]);

function normalizeEin(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 9 ? digits : null;
}

function formatEin(digits) {
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}

// "https://www.example.org/about" -> "example.org"
function websiteDomain(website) {
  const text = String(website || '').trim();
  if (!text) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    return host.includes('.') ? host : null;
  } catch {
    return null;
  }
}

// True when the email is on the website's domain (or a subdomain of it), e.g. jo@greenworks.org + greenworks.org
function emailMatchesWebsite(email, domain) {
  const emailDomain = String(email || '').toLowerCase().split('@')[1];
  if (!emailDomain || !domain || FREE_EMAIL_DOMAINS.has(emailDomain)) return false;
  return emailDomain === domain || emailDomain.endsWith(`.${domain}`);
}

// Official IRS record for an EIN (ProPublica's copy of IRS data).
// Returns { found: false } when the IRS has no such EIN. Throws when ProPublica can't be reached,
// so an outage is never mistaken for "not a nonprofit".
async function fetchIrsRecord(einDigits) {
  const response = await fetch(`https://projects.propublica.org/nonprofits/api/v2/organizations/${einDigits}.json`);
  if (response.status === 404) return { found: false };
  if (!response.ok) throw new Error(`ProPublica returned ${response.status}`);
  const data = await response.json();
  if (!data.organization) return { found: false };
  const latest = (data.filings_with_data || []).find((f) => f.pdf_url);
  return { found: true, org: data.organization, latestFilingPdf: latest ? latest.pdf_url : null };
}

function propublicaPageUrl(einDigits) {
  return `https://projects.propublica.org/nonprofits/organizations/${einDigits}`;
}

async function sendPlainEmail({ to, subject, text, replyTo }) {
  try {
    await transporter.sendMail({ from: '"Need Fulfillment" <verify@need-fulfillment.org>', to, subject, text, replyTo });
  } catch (error) {
    console.error(`Email "${subject}" to ${to} failed:`, error.message);
  }
}

// Email the nonprofit's owner about its status (and the admin when a new review is needed)
async function sendNonprofitStatusEmails(nonprofitId, event) {
  const { rows } = await pool.query(
    `SELECT N.UN_OrgName, N.UN_EIN, N.UN_Status, N.UN_ReviewNote, N.UN_Website, N.UN_EmailDomainMatch,
            N.UN_EinFoundInIrs, N.UN_DocumentPath, U.U_Email, U.U_FirstName, U.U_LastName
     FROM UN_Nonprofits N LEFT JOIN U_Users U ON U.U_ID = N.U_ID WHERE N.UN_ID = $1`,
    [nonprofitId]
  );
  const n = rows[0];
  if (!n) return;
  const owner = `${n.u_firstname || ''} ${n.u_lastname || ''}`.trim() || 'there';
  const org = n.un_orgname;

  const ownerMessages = {
    submitted: {
      subject: `We received your verification request for ${org}`,
      text: `Hi ${owner},\n\nThanks for submitting ${org} (EIN ${n.un_ein}) for verification on Need Fulfillment.\n\n` +
        `Status: Pending review. Our team checks every organization before it appears on the Needs Map. ` +
        `We'll email you when it has been reviewed.\n\nNeed Fulfillment`,
    },
    approved: {
      subject: `${org} is verified on Need Fulfillment`,
      text: `Hi ${owner},\n\nGood news: ${org} has been verified and now appears on the Needs Map.\n\nNeed Fulfillment`,
    },
    rejected: {
      subject: `Update on your verification request for ${org}`,
      text: `Hi ${owner},\n\nWe weren't able to verify ${org}.\n\nReason: ${n.un_reviewnote || 'not given'}\n\n` +
        `You can update your details or upload your IRS determination letter on your My Profile page and submit again.\n\nNeed Fulfillment`,
    },
    revoked: {
      subject: `${org} is no longer verified on Need Fulfillment`,
      text: `Hi ${owner},\n\nThe verification for ${org} has been removed, so it no longer appears on the Needs Map.\n\n` +
        `Reason: ${n.un_reviewnote || 'not given'}\n\nYou can update your details on your My Profile page and submit again.\n\nNeed Fulfillment`,
    },
    needs_review: {
      subject: `Action needed: ${org} on Need Fulfillment`,
      text: `Hi ${owner},\n\nDuring our monthly check, we couldn't find ${org} (EIN ${n.un_ein}) in the current IRS nonprofit records. ` +
        `It is hidden from the Needs Map until our team reviews it. You may be asked for your IRS determination letter.\n\nNeed Fulfillment`,
    },
  };

  if (n.u_email && ownerMessages[event]) {
    await sendPlainEmail({ to: n.u_email, ...ownerMessages[event] });
  }

  if (event === 'submitted' || event === 'needs_review') {
    await sendPlainEmail({
      to: ADMIN_EMAIL,
      replyTo: n.u_email || undefined,
      subject: event === 'submitted' ? `New nonprofit to verify: ${org}` : `Monthly IRS check flagged: ${org}`,
      text: `${event === 'submitted' ? 'A nonprofit was submitted for verification.' : 'The monthly IRS re-check could not find this EIN.'}\n\n` +
        `Organization: ${org}\nEIN: ${n.un_ein}\nWebsite: ${n.un_website || 'not given'}\n` +
        `Submitted by: ${owner} <${n.u_email || 'no email'}>\n` +
        `Email domain matches website: ${n.un_emaildomainmatch ? 'yes' : 'no'}\n` +
        `EIN found in IRS records: ${n.un_einfoundinirs ? 'yes' : 'no'}\n` +
        `IRS letter uploaded: ${n.un_documentpath ? 'yes' : 'no'}\n\n` +
        `Review it in the Admin area of Need Fulfillment.`,
    });
  }
}

// Checks a nonprofit submission (from Register or My Profile) and works out everything to save.
// Returns { error: 'message for the user' } or { value: {...} }. Does not write to the database.
async function prepareNonprofitSubmission({ body, file, userEmail, existing }) {
  const fail = (message) => ({ error: message });

  const ein = normalizeEin(body.NonprofitEIN);
  if (!ein) return fail("Please enter your nonprofit's 9-digit EIN (for example 12-3456789).");

  const website = String(body.NonprofitWebsite || '').trim();
  const domain = websiteDomain(website);
  if (!domain) return fail("Please enter your organization's website (for example www.example.org).");

  if (!isTrue(body.attestedRepresentative)) {
    return fail('Please confirm that you are a legal or authorized representative of this organization.');
  }

  let irs;
  try {
    irs = await fetchIrsRecord(ein);
  } catch (error) {
    console.error('IRS lookup failed:', error.message);
    return fail('We could not reach the IRS nonprofit records right now. Please try again in a few minutes.');
  }

  let orgName;
  let location;
  if (isTrue(body.isManualNonprofit)) {
    orgName = String(body.ManualNonprofitName || '').trim();
    location = {
      address: String(body.ManualNonprofitAddress || '').trim(),
      city: String(body.ManualNonprofitCity || '').trim(),
      state: String(body.ManualNonprofitState || '').trim(),
      zip: String(body.ManualNonprofitZip || '').trim() || null,
    };
    if (!orgName || !location.address || !location.city || !location.state) {
      return fail('Please fill in the nonprofit name, address, city and state.');
    }
  } else {
    orgName = String(body.NonprofitName || '').trim();
    const selectedEin = normalizeEin(body.SelectedNonprofitEIN);
    if (!orgName || !selectedEin) return fail('Please click your organization in the search results to select it.');
    if (selectedEin !== ein) {
      return fail('The EIN you entered does not match the organization you selected. Please check it.');
    }
    if (!irs.found || !irs.org.address) {
      return fail('We could not find this EIN in the IRS nonprofit records. Check the EIN, or use "Enter manually".');
    }
    location = {
      address: irs.org.address,
      city: irs.org.city,
      state: irs.org.state,
      zip: irs.org.zipcode ? String(irs.org.zipcode).slice(0, 5) : null,
    };
  }

  const geoLocation = await geocodeStreetAddress(location);
  if (!geoLocation) {
    return fail(`We couldn't find "${location.address}, ${location.city}, ${location.state}" on the map. Please check the address.`);
  }

  const emailDomainMatch = emailMatchesWebsite(userEmail, domain);
  const documentRequired = !emailDomainMatch || !irs.found;
  const hasDocument = Boolean(file) || Boolean(existing && existing.un_documentpath);
  if (documentRequired && !hasDocument) {
    return fail(
      irs.found
        ? "Your email address isn't on your organization's website domain, so please upload your IRS determination letter (PDF, JPG or PNG)."
        : 'This EIN is not in the IRS records yet, so please upload your IRS determination letter (PDF, JPG or PNG).'
    );
  }

  return {
    value: {
      orgName,
      ...location,
      geoLocation,
      ein: formatEin(ein),
      website,
      emailDomainMatch,
      einFoundInIrs: irs.found,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 255) : undefined,
    },
  };
}

// Writes a prepared nonprofit for a user (insert or update) inside an open transaction.
// Returns { id, status, resubmitted } where resubmitted means it now needs (re)review.
async function saveNonprofitForUser(client, userId, value, file, existing) {
  const newDocPath = file ? file.path : existing ? existing.un_documentpath : null;
  const newDocName = file ? file.originalname : existing ? existing.un_documentoriginalname : null;

  let status = 'pending';
  if (existing) {
    const materialChange =
      existing.un_orgname !== value.orgName ||
      existing.un_ein !== value.ein ||
      existing.un_address !== value.address ||
      existing.un_city !== value.city ||
      existing.un_state !== value.state ||
      String(existing.un_zip || '') !== String(value.zip || '') ||
      (existing.un_website || '') !== value.website ||
      Boolean(file);
    // An approved nonprofit stays approved unless something that was verified changed
    status = existing.un_status === 'approved' && !materialChange ? 'approved' : 'pending';
  }
  const resubmitted = status === 'pending' && (!existing || existing.un_status !== 'pending' || Boolean(file));

  const params = [
    value.orgName, value.address, value.city, value.state, value.zip, value.geoLocation, value.ein,
    value.website, value.emailDomainMatch, value.einFoundInIrs, newDocPath, newDocName, status, userId,
  ];

  if (existing) {
    await client.query(
      `UPDATE UN_Nonprofits
       SET UN_OrgName = $1, UN_Address = $2, UN_City = $3, UN_State = $4, UN_Zip = $5,
           UN_Geocoordinates = $6, UN_EIN = $7, UN_Website = $8, UN_EmailDomainMatch = $9,
           UN_EinFoundInIrs = $10, UN_DocumentPath = $11, UN_DocumentOriginalName = $12,
           UN_AttestedRepresentative = TRUE, UN_Status = $13,
           UN_SubmittedAt = CASE WHEN $13 = 'pending' THEN NOW() ELSE UN_SubmittedAt END,
           UN_ReviewNote = CASE WHEN $13 = 'pending' THEN NULL ELSE UN_ReviewNote END
       WHERE U_ID = $14`,
      params
    );
    if (value.description !== undefined) {
      await client.query('UPDATE UN_Nonprofits SET UN_Description = $1 WHERE U_ID = $2', [value.description, userId]);
    }
    return { id: existing.un_id, status, resubmitted };
  }

  const inserted = await client.query(
    `INSERT INTO UN_Nonprofits
       (UN_OrgName, UN_Address, UN_City, UN_State, UN_Zip, UN_Geocoordinates, UN_EIN, UN_Website,
        UN_EmailDomainMatch, UN_EinFoundInIrs, UN_DocumentPath, UN_DocumentOriginalName, UN_Status,
        U_ID, UN_AttestedRepresentative, UN_SubmittedAt, UN_Description)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, TRUE, NOW(), $15)
     RETURNING UN_ID`,
    [...params, value.description || null]
  );
  return { id: inserted.rows[0].un_id, status, resubmitted: true };
}

// Turn a street address into "latitude,longitude" with Mapbox. Returns null if not found.
async function geocodeStreetAddress({ address, city, state, zip }) {
  const response = await geocodingClient.forwardGeocode({
    query: `${address}, ${city}, ${state} ${zip || ''}`.trim(),
    countries: ['us'],
    types: ['address', 'poi'],
    limit: 1,
  }).send();
  const feature = response.body.features && response.body.features[0];
  if (!feature) return null;

  // Mapbox always returns its "closest" guess, even for a made-up address (it will match just the
  // street, or a different street). Only accept a confident match to the actual building/place.
  const isPlace = feature.place_type.includes('poi');
  const accuracy = feature.properties && feature.properties.accuracy;
  const matchedBuilding = ['rooftop', 'parcel', 'point', 'interpolated'].includes(accuracy);
  if (feature.relevance < 0.9 || (!isPlace && !matchedBuilding)) return null;

  const [lng, lat] = feature.geometry.coordinates;
  return `${lat},${lng}`;
}

app.post('/api/register', acceptIrsLetter, async (req, res) => {
  const file = req.file;
  try {
    // Check the nonprofit (if any) BEFORE creating the account, so a problem doesn't leave a half-made account
    let nonprofit = null;
    if (isTrue(req.body.isNonprofit)) {
      const prepared = await prepareNonprofitSubmission({ body: req.body, file, userEmail: req.body.U_Email, existing: null });
      if (prepared.error) {
        removeUploadedFile(file && file.path);
        return res.status(400).send(prepared.error);
      }
      nonprofit = prepared.value;
    }

    const newUserId = await registerUser(req.body);

    if (nonprofit) {
      const client = await pool.connect();
      try {
        const saved = await saveNonprofitForUser(client, newUserId, nonprofit, file, null);
        await sendNonprofitStatusEmails(saved.id, 'submitted');
      } finally {
        client.release();
      }
    }

    // Generate a verification link
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationLink = `${SITE_URL}/verify?token=${verificationToken}`;

    // Save the token in the database
    await pool.query(
      `INSERT INTO VerificationTokens (U_ID, Token) VALUES ($1, $2)`,
      [newUserId, verificationToken]
    );

    if (IS_DEV) {
      // Development: verification is off (account already verified); print the link instead of emailing it
      console.log(`[dev] Verification email not sent. Link for ${req.body.U_Email}: ${verificationLink}`);
    } else {
      // Send the verification email
      await sendVerificationEmail(req.body.U_Email, req.body.U_FirstName, verificationLink);
    }

    // Remember (for this browser only) which account was just created, so the Welcome page can
    // save the location they allow to this account. This does NOT log them in.
    req.session.newlyRegisteredUserId = newUserId;

    // Save before replying, so the Welcome page's location request (sent right after) finds it
    req.session.save((err) => {
      if (err) console.error('Error saving registration session:', err);
      res.json({ success: true, userId: newUserId });
    });
  } catch (error) {
    console.error("Error during registration:", error);
    res.status(500).json({ error: "Registration failed" });
  }
});

app.get('/api/geocode', async (req, res) => {
  const { latitude, longitude } = req.query;

  if (!latitude || !longitude) {
    return res.status(400).json({ error: 'Latitude and longitude are required' });
  }

  try {
    const response = await geocodingClient.reverseGeocode({
      query: [parseFloat(longitude), parseFloat(latitude)],
      types: ['place', 'postcode', 'region']
    }).send();

    const results = response.body.features;
    if (results && results.length > 0) {
      const cityFeature = results.find(feature => feature.place_type.includes('place'));
      const stateFeature = results.find(feature => feature.place_type.includes('region'));
      const zipFeature = results.find(feature => feature.place_type.includes('postcode'));

      const city = cityFeature ? cityFeature.text : 'Unknown';
      const state = stateFeature ? stateFeature.text : 'Unknown';
      const zip = zipFeature ? zipFeature.text : 'Unknown';

      return res.json({
        city,
        state,
        zip
      });
    } else {
      return res.status(404).json({ error: 'Location data not found' });
    }
  } catch (error) {
    console.error('Geocoding error:', error);
    return res.status(500).json({ error: 'Error retrieving geolocation data' });
  }
});

// ProPublica Nonprofit API endpoint
app.get('/api/nonprofits', async (req, res) => {
  //const { state, city, name } = req.query;
  try {
    const encodedState = encodeURIComponent(`state[id]`);
    //const response = await fetch(`https://projects.propublica.org/nonprofits/api/v2/search.json?name=${name}&${encodedState}=${state}`);
    const response = await fetch(`https://projects.propublica.org/nonprofits/api/v2/search.json?q=${req.query.q}`);
    const data = await response.json();
    console.log('Fetched nonprofits data:', data);
    res.json(data);
  } catch (error) {
    console.error('Error fetching nonprofits:', error);
    res.status(500).json({ error: 'Failed to fetch nonprofit data' });
  }
});

// Endpoint to register non-profit with geolocation
app.post('/api/register-nonprofit', async (req, res) => {
  const { orgName, address, address2, city, state, zip, ein } = req.body;
  try {
    // Geocode the address using MapBox
    const response = await geocodingClient.forwardGeocode({
      query: `${address}, ${city}, ${state} ${zip}`,
      limit: 1
    }).send();

    const coordinates = response.body.features[0].geometry.coordinates;
    const geoLocation = `${coordinates[1]},${coordinates[0]}`.replace(/\(|\)/g, ''); // latitude,longitude
    
    // Insert non-profit data into UN_Nonprofits table
    await pool.query(
      'INSERT INTO UN_Nonprofits (UN_OrgName, UN_Address, UN_Address2, UN_City, UN_State, UN_Zip, UN_Geocoordinates, UN_EIN) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
      [orgName, address, address2, city, state, zip, geoLocation, ein]
    );

    res.status(201).send('Non-profit registered successfully');
  } catch (error) {
    console.error('Error registering non-profit:', error);
    res.status(500).send('Internal server error');
  }
});

app.get('/api/get-nonprofits', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT UN_OrgName AS name, UN_Geocoordinates::text AS geolocation, UN_Description as description
      FROM UN_Nonprofits
      WHERE UN_Status = 'approved' AND UN_Geocoordinates IS NOT NULL;
    `);

    const geoJson = {
      type: 'FeatureCollection',
      features: result.rows.map(row => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: String(row.geolocation).replace(/\(|\)/g, '').split(',').reverse().map(Number), // Remove parentheses and split
        },
        properties: {
          name: row.name,
          description: row.description,
        },
      })),
    };

    res.json(geoJson);
  } catch (error) {
    console.error('Error fetching nonprofits data:', error);
    res.status(500).json({ error: 'Failed to fetch nonprofits data' });
  }
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const result = await pool.query('SELECT U_ID, U_Email, U_Password, U_Active FROM U_Users WHERE U_Email = $1 ORDER BY U_ID LIMIT 1', [email]);
    const user = result.rows[0];
    if (user && user.u_password && password) {
      // Stored passwords are bcrypt hashes; compare the typed password against the hash
      const match = await bcrypt.compare(password, user.u_password);
      if (match && !user.u_active) {
        // Correct password, but the email hasn't been verified yet (live mode only; dev accounts start verified)
        return res.status(403).json({
          notVerified: true,
          message: 'Please verify your email before logging in. Check your inbox for the verification link.',
        });
      }
      if (match) {
        req.session.userId = user.u_id;
        // Finish saving the login BEFORE replying; otherwise the browser's very next request
        // (the page asking "am I logged in?") can arrive before it's saved and get "no"
        req.session.save((err) => {
          if (err) {
            console.error('Error saving login session:', err);
            return res.status(500).send('Internal server error');
          }
          res.send('Login successful');
        });
      } else {
        res.status(401).send('Invalid email or password');
      }
    } else {
      res.status(401).send('Invalid email or password');
    }
  } catch (error) {
    console.error('Database query error:', error);
    res.status(500).send('Internal server error');
  }
});

app.get('/api/check-login', async (req, res) => {
  if (!req.session.userId) {
    return res.json({ loggedIn: false, isAdmin: false });
  }
  try {
    const result = await pool.query('SELECT U_IsAdmin FROM U_Users WHERE U_ID = $1', [req.session.userId]);
    res.json({ loggedIn: true, isAdmin: Boolean(result.rows[0] && result.rows[0].u_isadmin) });
  } catch (error) {
    console.error('Error checking login:', error);
    res.json({ loggedIn: true, isAdmin: false });
  }
});

// Send a new verification email (from the Login page, for accounts that haven't verified yet).
// Always gives the same answer, so it can't be used to find out which emails have accounts.
app.post('/api/resend-verification', async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const answer = "If that account still needs verification, we've sent a new verification email. Please check your inbox.";
  if (!email) return res.status(400).send('Please enter your email address.');
  try {
    const { rows } = await pool.query(
      'SELECT U_ID, U_FirstName, U_Active FROM U_Users WHERE U_Email = $1 ORDER BY U_ID LIMIT 1',
      [email]
    );
    const user = rows[0];
    if (user && !user.u_active) {
      const token = crypto.randomBytes(32).toString('hex');
      await pool.query('INSERT INTO VerificationTokens (U_ID, Token) VALUES ($1, $2)', [user.u_id, token]);
      const link = `${SITE_URL}/verify?token=${token}`;
      if (IS_DEV) {
        console.log(`[dev] Verification email not sent. Link for ${email}: ${link}`);
      } else {
        await sendVerificationEmail(email, user.u_firstname, link);
      }
    }
    res.send(answer);
  } catch (error) {
    console.error('Error resending verification:', error);
    res.status(500).send('Something went wrong. Please try again.');
  }
});

// Welcome page "Enable Location": save it to the account this browser just registered (not logged in yet),
// or to the logged-in user's account. Nobody can set another account's location.
app.post('/api/welcome-location', async (req, res) => {
  const userId = req.session.newlyRegisteredUserId || req.session.userId;
  if (!userId) return res.status(401).send('No account to save the location to.');
  const latitude = Number(req.body.latitude);
  const longitude = Number(req.body.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return res.status(400).send('Invalid location.');
  }
  try {
    await pool.query('UPDATE U_Users SET U_GeoLocation = $1 WHERE U_ID = $2', [`${latitude},${longitude}`, userId]);
    res.send('Location saved');
  } catch (error) {
    console.error('Error saving welcome location:', error);
    res.status(500).send('Internal server error');
  }
});

// Look up an EIN in the IRS records so the form can show the organization's official name and address
app.get('/api/nonprofit-lookup', async (req, res) => {
  const ein = normalizeEin(req.query.ein);
  if (!ein) return res.status(400).json({ error: 'Enter a 9-digit EIN' });
  try {
    const irs = await fetchIrsRecord(ein);
    if (!irs.found) return res.json({ found: false, ein: formatEin(ein) });
    const o = irs.org;
    res.json({
      found: true,
      ein: formatEin(ein),
      name: o.name,
      address: o.address,
      city: o.city,
      state: o.state,
      zip: o.zipcode ? String(o.zipcode).slice(0, 5) : null,
    });
  } catch (error) {
    console.error('Nonprofit lookup failed:', error.message);
    res.status(502).json({ error: 'IRS records are unavailable right now' });
  }
});

// ----- Admin area (only accounts with U_IsAdmin; checked on every request) -----
async function requireAdmin(req, res, next) {
  if (!req.session.userId) return res.status(401).send('Unauthorized');
  try {
    const result = await pool.query('SELECT U_IsAdmin FROM U_Users WHERE U_ID = $1', [req.session.userId]);
    if (!result.rows[0] || !result.rows[0].u_isadmin) return res.status(403).send('Admins only');
    next();
  } catch (error) {
    console.error('Admin check failed:', error);
    res.status(500).send('Internal server error');
  }
}

const NONPROFIT_STATUSES = ['pending', 'needs_review', 'approved', 'rejected'];

// List nonprofits by status, with everything the admin needs to decide
app.get('/api/admin/nonprofits', requireAdmin, async (req, res) => {
  const status = NONPROFIT_STATUSES.includes(req.query.status) ? req.query.status : 'pending';
  try {
    const { rows } = await pool.query(
      `SELECT N.UN_ID AS id, N.UN_OrgName AS name, N.UN_EIN AS ein, N.UN_Address AS address,
              N.UN_City AS city, N.UN_State AS state, N.UN_Zip AS zip, N.UN_Website AS website,
              N.UN_Status AS status, N.UN_AttestedRepresentative AS attested,
              N.UN_EinFoundInIrs AS einfoundinirs, N.UN_EmailDomainMatch AS emaildomainmatch,
              (N.UN_DocumentPath IS NOT NULL) AS hasdocument, N.UN_DocumentOriginalName AS documentname,
              N.UN_SubmittedAt AS submittedat, N.UN_ReviewedAt AS reviewedat, N.UN_ReviewNote AS reviewnote,
              N.UN_LastIrsCheck AS lastirscheck, N.UN_Description AS description,
              U.U_ID AS userid, U.U_FirstName || ' ' || U.U_LastName AS submittedby, U.U_Email AS email
       FROM UN_Nonprofits N
       LEFT JOIN U_Users U ON U.U_ID = N.U_ID
       WHERE N.UN_Status = $1
       ORDER BY N.UN_SubmittedAt DESC NULLS LAST`,
      [status]
    );

    // Links to the official IRS record and the latest IRS Form 990 (which lists the org's website)
    const withIrsLinks = await Promise.all(
      rows.map(async (row) => {
        const ein = normalizeEin(row.ein);
        let latestFilingPdf = null;
        if (ein) {
          try {
            latestFilingPdf = (await fetchIrsRecord(ein)).latestFilingPdf || null;
          } catch (error) {
            latestFilingPdf = null;
          }
        }
        return {
          ...row,
          websitedomain: websiteDomain(row.website),
          irsrecordurl: ein ? propublicaPageUrl(ein) : null,
          latestfilingpdf: latestFilingPdf,
        };
      })
    );

    const counts = await pool.query('SELECT UN_Status AS status, COUNT(*)::int AS count FROM UN_Nonprofits GROUP BY UN_Status');
    res.json({
      nonprofits: withIrsLinks,
      counts: Object.fromEntries(counts.rows.map((r) => [r.status, r.count])),
    });
  } catch (error) {
    console.error('Error listing nonprofits for admin:', error);
    res.status(500).send('Internal server error');
  }
});

// View an uploaded IRS letter (admins only; files are not publicly reachable)
app.get('/api/admin/nonprofits/:id/document', requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT UN_DocumentPath, UN_DocumentOriginalName FROM UN_Nonprofits WHERE UN_ID = $1',
      [req.params.id]
    );
    const doc = rows[0];
    const resolved = doc && doc.un_documentpath ? path.resolve(doc.un_documentpath) : null;
    if (!resolved || !resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).send('No document found');
    }
    const safeName = String(doc.un_documentoriginalname || path.basename(resolved)).replace(/[^\w.\- ]/g, '_');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.sendFile(resolved);
  } catch (error) {
    console.error('Error sending document:', error);
    res.status(500).send('Internal server error');
  }
});

// Approve / reject / revoke. Reject and revoke need a reason, which is emailed to the owner.
const ADMIN_ACTIONS = {
  approve: { from: ['pending', 'needs_review', 'rejected'], to: 'approved', email: 'approved', needsNote: false },
  reject: { from: ['pending', 'needs_review'], to: 'rejected', email: 'rejected', needsNote: true },
  revoke: { from: ['approved'], to: 'rejected', email: 'revoked', needsNote: true },
};

app.post('/api/admin/nonprofits/:id/:action', requireAdmin, async (req, res) => {
  const action = ADMIN_ACTIONS[req.params.action];
  if (!action) return res.status(404).send('Unknown action');
  const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
  if (action.needsNote && !note) return res.status(400).send('Please give a reason. It is emailed to the organization.');

  try {
    const result = await pool.query(
      `UPDATE UN_Nonprofits
       SET UN_Status = $1, UN_ReviewNote = $2, UN_ReviewedAt = NOW(), UN_ReviewedBy = $3,
           UN_LastIrsCheck = CASE WHEN $1 = 'approved' THEN NOW() ELSE UN_LastIrsCheck END
       WHERE UN_ID = $4 AND UN_Status = ANY($5::text[])
       RETURNING UN_ID`,
      [action.to, note || null, req.session.userId, req.params.id, action.from]
    );
    if (result.rowCount === 0) {
      return res.status(409).send('This nonprofit has changed since you loaded the page. Please refresh.');
    }
    await sendNonprofitStatusEmails(req.params.id, action.email);
    res.send('Done');
  } catch (error) {
    console.error('Error updating nonprofit status:', error);
    res.status(500).send('Internal server error');
  }
});

// ----- Monthly IRS re-check -----
// Once a day, re-check approved nonprofits that haven't been checked in 30 days. If an EIN that was in the
// IRS records is no longer there, the nonprofit is hidden ("needs_review") and both the admin and the owner
// are emailed. Nonprofits approved from an uploaded IRS letter (EIN not in the records) are not re-flagged.
// If ProPublica can't be reached, nothing is changed and it is tried again the next day.
async function runMonthlyIrsRecheck() {
  try {
    const { rows } = await pool.query(
      `SELECT UN_ID, UN_EIN FROM UN_Nonprofits
       WHERE UN_Status = 'approved' AND UN_EinFoundInIrs = TRUE
         AND (UN_LastIrsCheck IS NULL OR UN_LastIrsCheck < NOW() - INTERVAL '30 days')`
    );
    for (const row of rows) {
      const ein = normalizeEin(row.un_ein);
      let irs;
      try {
        irs = ein ? await fetchIrsRecord(ein) : { found: false };
      } catch (error) {
        console.error('IRS re-check skipped (ProPublica unreachable):', error.message);
        return; // try everything again tomorrow
      }
      if (irs.found) {
        await pool.query('UPDATE UN_Nonprofits SET UN_LastIrsCheck = NOW() WHERE UN_ID = $1', [row.un_id]);
      } else {
        await pool.query(
          `UPDATE UN_Nonprofits
           SET UN_Status = 'needs_review', UN_LastIrsCheck = NOW(),
               UN_ReviewNote = 'Monthly IRS re-check: this EIN was not found in the current IRS records.'
           WHERE UN_ID = $1`,
          [row.un_id]
        );
        await sendNonprofitStatusEmails(row.un_id, 'needs_review');
      }
      await new Promise((resolve) => setTimeout(resolve, 1000)); // be gentle with ProPublica
    }
    if (rows.length) console.log(`Monthly IRS re-check: checked ${rows.length} nonprofit(s).`);
  } catch (error) {
    console.error('Monthly IRS re-check failed:', error);
  }
}
setTimeout(runMonthlyIrsRecheck, 60 * 1000); // shortly after the server starts
setInterval(runMonthlyIrsRecheck, 24 * 60 * 60 * 1000); // then once a day

app.get('/logout', (req, res) => {
  // Finish ending the session before replying (same reason as saving at login)
  req.session.destroy((err) => {
    if (err) console.error('Error ending session:', err);
    res.send('Logged out');
  });
});

// Get user's location
app.get('/api/get-user-location', async (req, res) => {
  console.log(session);
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }

  try {
    const result = await pool.query('SELECT U_GeoLocation FROM U_Users WHERE U_ID = $1', [req.session.userId]);
    const user = result.rows[0];

    if (user && user.u_geolocation) {
      const [latitude, longitude] = user.u_geolocation.split(',').map(Number);
      res.json({ latitude, longitude });
    } else {
      res.status(404).send('Location not found');
    }
  } catch (error) {
    console.error('Database query error:', error);
    res.status(500).send('Internal server error');
  }
});

app.get('/api/active-needs', async (req, res) => {
  try {
    const result = await pool.query('SELECT N_ID, N_Title FROM N_Needs WHERE N_Active = TRUE');
    res.json(result.rows);
  } catch (error) {
    console.error('Database query error:', error);
    res.status(500).send('Internal server error');
  }
});

app.post('/api/post-need', async (req, res) => {
  const { need, description, geoLocation } = req.body;

  try {
    let uniqueGeoLocation = geoLocation;

    // Check for existing records with the same geoLocation
    const result = await pool.query(
      'SELECT COUNT(*) AS count FROM UN_UserNeedsLnk WHERE UN_GeoLocation = $1',
      [geoLocation]
    );

    let { count } = result.rows[0];

    // Adjust geolocation until it is unique
    while (count > 0) {
      uniqueGeoLocation = adjustGeoLocation(uniqueGeoLocation);
      const newResult = await pool.query(
        'SELECT COUNT(*) AS count FROM UN_UserNeedsLnk WHERE UN_GeoLocation = $1',
        [uniqueGeoLocation]
      );
      count = newResult.rows[0].count;
    }

    // Insert the record with the unique geolocation
    await pool.query(
      'INSERT INTO UN_UserNeedsLnk (U_ID, N_ID, UN_Description, UN_GeoLocation, UN_Fulfilled, UN_PostedDate) VALUES ($1, $2, $3, $4, $5, NOW())',
      [req.session.userId, need, description, uniqueGeoLocation, false]
    );

    res.status(201).send('Need posted successfully');
  } catch (error) {
    console.error('Database query error:', error);
    res.status(500).send('Internal server error');
  }
});

// ----- My Needs: the logged-in user's own needs -----

// List all of the current user's needs (open and fulfilled), newest first
app.get('/api/my-needs', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }

  try {
    const result = await pool.query(
      `SELECT UN.UN_UserNeedID AS id,
              UN.N_ID AS n_id,
              N.N_Title AS need,
              UN.UN_Description AS details,
              UN.UN_PostedDate AS posteddate,
              UN.UN_Fulfilled AS fulfilled,
              UN.UN_FulfillmentDate AS fulfillmentdate,
              UN.UN_FulfillmentNotes AS fulfillmentnotes
       FROM UN_UserNeedsLnk UN
       JOIN N_Needs N ON UN.N_ID = N.N_ID
       WHERE UN.U_ID = $1
       ORDER BY UN.UN_PostedDate DESC`,
      [req.session.userId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching my needs:', error);
    res.status(500).send('Internal server error');
  }
});

// Update the description of one of the current user's needs
app.put('/api/my-needs/:id', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }
  const { description } = req.body;
  if (typeof description !== 'string' || !description.trim()) {
    return res.status(400).send('Description is required');
  }

  try {
    const result = await pool.query(
      `UPDATE UN_UserNeedsLnk SET UN_Description = $1
       WHERE UN_UserNeedID = $2 AND U_ID = $3`,
      [description.trim().slice(0, 500), req.params.id, req.session.userId]
    );
    if (result.rowCount === 0) return res.status(404).send('Need not found');
    res.send('Need updated');
  } catch (error) {
    console.error('Error updating need:', error);
    res.status(500).send('Internal server error');
  }
});

// Mark one of the current user's needs fulfilled (with optional notes) or reopen it
app.put('/api/my-needs/:id/fulfilled', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }
  const fulfilled = req.body.fulfilled === true;
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim().slice(0, 500) : null;

  try {
    const result = await pool.query(
      `UPDATE UN_UserNeedsLnk
       SET UN_Fulfilled = $1,
           UN_FulfillmentDate = CASE WHEN $1 THEN NOW() ELSE NULL END,
           UN_FulfillmentNotes = CASE WHEN $1 THEN $2 ELSE NULL END
       WHERE UN_UserNeedID = $3 AND U_ID = $4`,
      [fulfilled, notes || null, req.params.id, req.session.userId]
    );
    if (result.rowCount === 0) return res.status(404).send('Need not found');
    res.send(fulfilled ? 'Need marked fulfilled' : 'Need reopened');
  } catch (error) {
    console.error('Error updating need status:', error);
    res.status(500).send('Internal server error');
  }
});

// Delete one of the current user's needs
app.delete('/api/my-needs/:id', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }

  try {
    const result = await pool.query(
      'DELETE FROM UN_UserNeedsLnk WHERE UN_UserNeedID = $1 AND U_ID = $2',
      [req.params.id, req.session.userId]
    );
    if (result.rowCount === 0) return res.status(404).send('Need not found');
    res.send('Need deleted');
  } catch (error) {
    console.error('Error deleting need:', error);
    res.status(500).send('Internal server error');
  }
});

function adjustGeoLocation(geoLocation) {
  // Parse the latitude and longitude
  const [latitude, longitude] = geoLocation.split(',').map(Number);

  // Increment by a small amount to create a slight adjustment
  const adjustedLatitude = latitude + Math.random() * 0.00009 - 0.00004; // Adjust by a random amount within ±0.000045 degrees
  const adjustedLongitude = longitude + Math.random() * 0.00009 - 0.00004; // Adjust by a random amount within ±0.000045 degrees

  // Return the adjusted coordinates as a comma-separated string
  return `${adjustedLatitude},${adjustedLongitude}`;
}

app.get('/api/user/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    const result = await pool.query('SELECT U_FirstName, U_LastName FROM U_Users WHERE U_ID = $1', [userId]);

    if (result.rows.length === 0) {
      return res.status(404).send('User not found');
    }

    const user = result.rows[0];
    res.json({
      firstName: user.u_firstname,
      lastName: user.u_lastname
    });
  } catch (error) {
    console.error('Error fetching user information:', error);
    res.status(500).send('Internal server error');
  }
});

app.post('/api/send-message', async (req, res) => {
  const { recipientId, UN_Message } = req.body;

  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }

  try {
    // Fetch the recipient user's first name and last name
    const recipientResult = await pool.query('SELECT U_FirstName, U_LastName FROM U_Users WHERE U_ID = $1', [recipientId]);

    if (recipientResult.rows.length === 0) {
      return res.status(404).send('Recipient not found');
    }

    const recipient = recipientResult.rows[0];

    // Insert the new message into UN_Messages table
    await pool.query(
      'INSERT INTO UN_Messages (U_ID, UN_MessageTo, UN_Message, UN_Date, UN_Viewed, UN_IsParent) VALUES ($1, $2, $3, NOW(), $4, $5)',
      [req.session.userId, recipientId, UN_Message, false, true]
    );

    // Send response with recipient's first name and last name
    res.status(201).json({
      message: 'Message sent successfully',
      recipientFirstName: recipient.u_firstname,
      recipientLastName: recipient.u_lastname,
    });
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).send('Internal server error');
  }
});

app.get('/api/messages', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }

  try {
    const result = await pool.query(`
      SELECT 
        M.M_MessageID, 
        M.UN_Message, 
        M.UN_Date, 
        M.UN_Viewed, 
        M.UN_ReplyTo,
        M.UN_IsParent,
        U.U_FirstName || ' ' || U.U_LastName AS senderName
      FROM UN_Messages M
      JOIN U_Users U ON M.U_ID = U.U_ID
      WHERE M.UN_MessageTo = $1
      ORDER BY M.UN_Date DESC
    `, [req.session.userId]);

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching messages:', err);
    res.status(500).send('Server error');
  }
});

app.post('/api/messages/reply', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }

  const { message, replyTo } = req.body;

  try {
    // Ensure req.session.userId is correctly assigned
    const userId = req.session.userId;

    // Insert the reply message into the database
    await pool.query(`
      INSERT INTO UN_Messages (UN_Message, UN_Date, UN_Viewed, UN_MessageTo, UN_ReplyTo, U_ID, UN_IsParent)
      VALUES ($1, NOW(), false, $2, $3, $4, false)
    `, [message, userId, replyTo, userId]);

    // Fetch updated messages to return to the client
    const result = await pool.query(`
      SELECT 
        M.M_MessageID, 
        M.UN_Message, 
        M.UN_Date, 
        M.UN_Viewed, 
        M.UN_ReplyTo,
        M.UN_IsParent,
        U.U_FirstName || ' ' || U.U_LastName AS senderName
      FROM UN_Messages M
      JOIN U_Users U ON M.U_ID = U.U_ID
      WHERE M.UN_MessageTo = $1
      ORDER BY M.UN_Date DESC
    `, [userId]);

    res.json(result.rows);
  } catch (err) {
    console.error('Error inserting reply:', err);
    res.status(500).send('Server error');
  }
});

app.post('/api/sendfeedback', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }

  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  const isOrganization = req.body.isOrganization === true;
  const organizationName =
    isOrganization && typeof req.body.organizationName === 'string' && req.body.organizationName.trim()
      ? req.body.organizationName.trim()
      : null;

  if (!message) {
    return res.status(400).send('Feedback message is required');
  }

  try {
    const userId = req.session.userId;

    // Save the feedback
    await pool.query(
      `INSERT INTO feedback (U_ID, F_Message, F_IsOrganization, F_OrganizationName)
       VALUES ($1, $2, $3, $4)`,
      [userId, message, isOrganization, organizationName]
    );

    // Email it to the team. The feedback is already saved, so an email failure
    // is logged but does not fail the request.
    try {
      const userResult = await pool.query(
        'SELECT U_FirstName, U_LastName, U_Email FROM U_Users WHERE U_ID = $1',
        [userId]
      );
      const user = userResult.rows[0] || {};
      const fullName = `${user.u_firstname || ''} ${user.u_lastname || ''}`.trim() || 'Unknown user';

      await transporter.sendMail({
        from: '"Need Fulfillment Feedback" <verify@need-fulfillment.org>',
        to: 'info@need-fulfillment.org',
        replyTo: user.u_email || undefined,
        subject: `New feedback from ${fullName}${organizationName ? ` (${organizationName})` : ''}`,
        text:
          `From: ${fullName} <${user.u_email || 'no email'}>\n` +
          `On behalf of an organization: ${isOrganization ? `Yes — ${organizationName || 'name not given'}` : 'No'}\n\n` +
          `${message}\n`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px;">
            <h2 style="color: #2c2e43;">New Feedback</h2>
            <p><strong>From:</strong> ${escapeHtml(fullName)} &lt;${escapeHtml(user.u_email || 'no email')}&gt;</p>
            <p><strong>On behalf of an organization:</strong> ${
              isOrganization ? `Yes — ${escapeHtml(organizationName || 'name not given')}` : 'No'
            }</p>
            <p style="white-space: pre-wrap; border-left: 4px solid #1f9ce9; padding-left: 12px;">${escapeHtml(message)}</p>
          </div>
        `,
      });
    } catch (emailError) {
      console.error('Feedback saved but email to info@need-fulfillment.org failed:', emailError);
    }

    res.status(201).send('Feedback received');
  } catch (err) {
    console.error('Error saving feedback:', err);
    res.status(500).send('Server error');
  }
});

// Escape user-supplied text before putting it into an HTML email
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Save the logged-in user's profile (email, registration date and active flag are not editable here)
app.post('/api/edit-profile', acceptIrsLetter, async (req, res) => {
  const file = req.file;
  // On any early exit, don't keep an uploaded file that won't be used
  const reject = (status, message) => {
    removeUploadedFile(file && file.path);
    return res.status(status).send(message);
  };

  if (!req.session.userId) {
    return reject(401, 'Unauthorized');
  }

  const { U_FirstName, U_LastName, U_City, U_State, U_Zip, U_HasNeedsNow, U_GeoLocation } = req.body;

  if (!U_FirstName || !U_LastName) {
    return reject(400, 'First and last name are required');
  }

  // U_Zip is an integer column
  const zip = U_Zip === '' || U_Zip === null || U_Zip === undefined ? null : parseInt(U_Zip, 10);
  if (zip !== null && Number.isNaN(zip)) {
    return reject(400, 'Zip must be a number');
  }

  const userId = req.session.userId;
  const client = await pool.connect();
  try {
    // ----- Step 1: check the nonprofit (IRS lookup, address, proof) BEFORE saving anything -----
    const existingRows = await client.query('SELECT * FROM UN_Nonprofits WHERE U_ID = $1', [userId]);
    const existing = existingRows.rows[0] || null;

    let nonprofit = null; // stays null when the box is unchecked
    if (isTrue(req.body.isNonprofit)) {
      const userRow = await client.query('SELECT U_Email FROM U_Users WHERE U_ID = $1', [userId]);
      const prepared = await prepareNonprofitSubmission({
        body: req.body, file, userEmail: userRow.rows[0] && userRow.rows[0].u_email, existing,
      });
      if (prepared.error) {
        return reject(400, prepared.error);
      }
      nonprofit = prepared.value;
    }

    // ----- Step 2: save the user and the nonprofit together (all or nothing) -----
    await client.query('BEGIN');

    const result = await client.query(
      `UPDATE U_Users
       SET U_FirstName = $1,
           U_LastName = $2,
           U_City = $3,
           U_State = $4,
           U_Zip = $5,
           U_HasNeedsNow = $6,
           U_GeoLocation = $7
       WHERE U_ID = $8`,
      [U_FirstName, U_LastName, U_City || null, U_State || null, zip, isTrue(U_HasNeedsNow), U_GeoLocation || null, userId]
    );
    if (result.rowCount === 0) {
      await client.query('ROLLBACK');
      return reject(404, 'Profile not found');
    }

    let saved = null;
    if (!nonprofit) {
      // Box unchecked: remove this user's nonprofit (the page warns them in red first)
      await client.query('DELETE FROM UN_Nonprofits WHERE U_ID = $1', [userId]);
    } else {
      saved = await saveNonprofitForUser(client, userId, nonprofit, file, existing);
    }

    await client.query('COMMIT');

    // Tidy up files that are no longer referenced (replaced letter, or nonprofit removed)
    if (existing && existing.un_documentpath && (!nonprofit || file)) {
      removeUploadedFile(existing.un_documentpath);
    }

    if (saved && saved.resubmitted) {
      await sendNonprofitStatusEmails(saved.id, 'submitted');
    }

    res.send(saved && saved.status === 'pending'
      ? 'Profile saved. Your nonprofit has been submitted for verification.'
      : 'Profile saved');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    removeUploadedFile(file && file.path);
    console.error('Error saving profile:', error);
    res.status(500).send('Internal server error');
  } finally {
    client.release();
  }
});

app.get('/api/get-profile', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).send('Unauthorized');
  }

  try {
    const result = await pool.query(`
      SELECT 
        U_Email, 
        U_FirstName, 
        U_LastName, 
        U_City, 
        U_State, 
        U_Zip, 
        U_HasNeedsNow, 
        U_GeoLocation, 
        N.UN_OrgName AS NonprofitName,
        N.UN_Address AS ManualNonprofitAddress,
        N.UN_City AS ManualNonprofitCity,
        N.UN_State AS ManualNonprofitState,
        N.UN_Zip AS ManualNonprofitZip,
        N.UN_EIN AS NonprofitEIN,
        N.UN_Website AS NonprofitWebsite,
        N.UN_Status AS NonprofitStatus,
        N.UN_ReviewNote AS NonprofitReviewNote,
        N.UN_DocumentOriginalName AS NonprofitDocumentName,
        N.UN_AttestedRepresentative AS NonprofitAttested
      FROM U_Users U
      LEFT JOIN UN_Nonprofits N ON U.U_ID = N.U_ID
      WHERE U.U_ID = $1
    `, [req.session.userId]);

    if (result.rows.length === 0) {
      return res.status(404).send('Profile not found');
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).send('Internal server error');
  }
});

// Route to handle email verification
app.get('/verify', async (req, res) => {
  const { token } = req.query;

  if (!token) {
    return res.status(400).send('Verification token is required.');
  }

  try {
    // Check if the token exists in the VerificationTokens table
    const result = await pool.query(
      `SELECT U_ID FROM VerificationTokens WHERE Token = $1`,
      [token]
    );

    if (result.rows.length === 0) {
      return res.status(400).send('Invalid or expired verification token.');
    }

    const userId = result.rows[0].u_id;

    // Mark the user as verified
    await pool.query(
      `UPDATE U_Users SET U_Active = TRUE WHERE U_ID = $1`,
      [userId]
    );

    // Delete the token from the VerificationTokens table
    await pool.query(
      `DELETE FROM VerificationTokens WHERE Token = $1`,
      [token]
    );

    res.send('Email verified successfully. You can now log in.');
  } catch (error) {
    console.error('Error verifying email:', error);
    res.status(500).send('Internal server error.');
  }
});

app.listen(port, () => {
  console.log(`Need Fulfillment app listening at ${port}`);
});

// Default route for testing
app.get('/', (req, res) => {
  console.log('Test endpoint hit');
  res.send('Test!');
});
