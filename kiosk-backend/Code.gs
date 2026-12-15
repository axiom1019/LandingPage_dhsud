/**
 * PACDO Kiosk backend (Walk-in Client E-Logbook).
 *
 * The kiosk page itself is hosted at https://dhsudr10.axiomaip.com/kiosk
 * (Google's Apps Script page frame no longer allows webcam access).
 * This script only saves what the page sends: the photo and signature go
 * to Drive, and one row goes to the "Responses" sheet, in the same 16
 * columns as before so the Source and Tabulations tabs keep working.
 *
 * Deploy: Deploy > Manage deployments > edit the current web app >
 * Version: New version. Keep "Execute as: Me" and "Who has access: Anyone".
 *
 * Small-scale note: Apps Script suits one kiosk. For more kiosks or offices,
 * move this to the office server with a proper database.
 */

const SPREADSHEET_ID = '1GBClDlR1g4mtyhLrBi0s9_Ghr8t0RWW-7Ww5WCwdjrA';
const SHEET_NAME = 'Responses';
const FOLDER_ID = 'REPLACE_WITH_YOUR_FOLDER_ID'; // optional - leave as placeholder to use "Kiosk_Captures2"
const NEW_KIOSK_URL = 'https://dhsudr10.axiomaip.com/kiosk';
const SENIOR_AGE = 60;
const MAX_IMAGE_CHARS = 3 * 1024 * 1024; // about 2 MB per image

/** Old link: send people to the new kiosk page. */
function doGet(e) {
  var html = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<div style="font:18px system-ui,sans-serif;max-width:560px;margin:15vh auto;text-align:center;padding:20px">' +
    '<h2 style="color:#1e3a8a">Lumipat na ang PACDO Kiosk</h2>' +
    '<p>The kiosk has moved. Bookmark the new address:</p>' +
    '<p><a href="' + NEW_KIOSK_URL + '" target="_top" style="font-size:22px">' + NEW_KIOSK_URL + '</a></p></div>';
  return HtmlService.createHtmlOutput(html)
    .setTitle('PACDO KIOSK')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** The kiosk page posts JSON here (sent as text/plain, so no CORS preflight). */
function doPost(e) {
  var result;
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    result = saveResponse(data);
  } catch (err) {
    console.error('doPost error:', err);
    result = { status: 'error', message: 'Hindi mabasa ang ipinadala.' };
  }
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Validates and saves one visit. Returns {status:'ok', todayCount} or {status:'error', message}. */
function saveResponse(data) {
  if (!data) return { status: 'error', message: 'Walang natanggap na datos.' };
  if (data.website) return { status: 'ok' }; // hidden field filled in: a bot, not a person

  var s = function (v, max) { return (v === undefined || v === null ? '' : String(v)).replace(/\s+/g, ' ').trim().slice(0, max || 300); };
  var name = s(data.name, 120);
  var contact = normalizePhone_(data.contact);
  var email = s(data.email, 120);
  var age = parseInt(data.age, 10);
  var pwd = s(data.pwd, 10);
  var purpose = s(data.purpose, 300);
  var clientType = s(data.clientType, 30);
  var gender = s(data.gender, 40);
  var region = s(data.region, 60);
  var transactionType = s(data.transactionType, 160);
  var photoDataUrl = String(data.photoDataUrl || '');
  var signatureDataUrl = String(data.signatureDataUrl || '');

  if (name.length < 3) return { status: 'error', message: 'Pangalan ay kailangan.' };
  if (!contact) return { status: 'error', message: 'Maling numero ng telepono (hal. 09171234567).' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 'error', message: 'Maling email.' };
  if (!(age >= 1 && age <= 120)) return { status: 'error', message: 'Maling edad.' };
  if (['Oo', 'Hindi'].indexOf(pwd) < 0) return { status: 'error', message: 'PWD ay kailangan.' };
  if (['Mamamayan', 'Negosyo', 'Gobyerno'].indexOf(clientType) < 0) return { status: 'error', message: 'Uri ng Kliyente ay kailangan.' };
  if (!gender) return { status: 'error', message: 'Kasarian ay kailangan.' };
  if (!region) return { status: 'error', message: 'Rehiyon ay kailangan.' };
  if (!transactionType) return { status: 'error', message: 'Uri ng transaksyon ay kailangan.' };
  if (purpose.length < 3) return { status: 'error', message: 'Layunin ng Pagbisita ay kailangan.' };
  if (!/^data:image\/(jpeg|png);base64,/.test(photoDataUrl) || photoDataUrl.length < 1000) return { status: 'error', message: 'Walang laman ang larawan. Kuhanan ulit.' };
  if (!/^data:image\/(jpeg|png);base64,/.test(signatureDataUrl) || signatureDataUrl.length < 500) return { status: 'error', message: 'Lagda ay kailangan.' };
  if (photoDataUrl.length > MAX_IMAGE_CHARS || signatureDataUrl.length > MAX_IMAGE_CHARS) return { status: 'error', message: 'Masyadong malaki ang larawan.' };

  var senior = age >= SENIOR_AGE ? 'Oo' : 'Hindi';

  try {
    var timestamp = new Date();
    var folder = (FOLDER_ID && FOLDER_ID !== 'REPLACE_WITH_YOUR_FOLDER_ID')
      ? DriveApp.getFolderById(FOLDER_ID)
      : getOrCreateFolder_('Kiosk_Captures2');

    var photoFile = folder.createFile(dataURItoBlob(photoDataUrl).setName('photo_' + timestamp.getTime() + '.jpg'));
    try { photoFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    var sigFile = folder.createFile(dataURItoBlob(signatureDataUrl).setName('signature_' + timestamp.getTime() + '.png'));
    try { sigFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}

    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);

    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (sheet.getLastRow() === 0) {
        sheet.appendRow([
          'Timestamp', 'Pangalan', 'Contact Number', 'Email', 'Senior', 'PWD', 'Layunin ng pagbisita',
          'Uri ng Kliyente', 'Kasarian', 'Edad', 'Rehiyon', 'Uri ng transaksyon',
          'Signature URL', 'Photo URL', 'Photo File ID', 'Signature File ID'
        ]);
      }
      // Same 16 columns, same order as before. Contact is stored as text so the leading 0 stays.
      sheet.appendRow([
        timestamp, safeCell_(name), "'" + contact, safeCell_(email), senior, pwd, safeCell_(purpose),
        clientType, gender, age, region, safeCell_(transactionType),
        sigFile.getUrl(), photoFile.getUrl(), photoFile.getId(), sigFile.getId()
      ]);
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }

    return { status: 'ok', todayCount: countToday_(sheet, timestamp) };
  } catch (err) {
    console.error('saveResponse error:', err);
    return { status: 'error', message: 'Hindi naisave. Pakisubukan ulit.' };
  }
}

/** 0917 123 4567, +63 917..., 917... -> 09171234567. Returns '' if not a PH mobile number. */
function normalizePhone_(v) {
  var d = String(v || '').replace(/\D/g, '');
  if (d.length === 12 && d.indexOf('63') === 0) d = '0' + d.slice(2);
  if (d.length === 10 && d.charAt(0) === '9') d = '0' + d;
  return /^09\d{9}$/.test(d) ? d : '';
}

/** Stops typed text like "=HYPERLINK(...)" from running as a formula in the sheet. */
function safeCell_(v) {
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

/** Number of visits logged today (Manila time), for the thank-you screen. */
function countToday_(sheet, now) {
  var tz = 'Asia/Manila';
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var last = sheet.getLastRow();
  var start = Math.max(2, last - 300);
  var values = sheet.getRange(start, 1, last - start + 1, 1).getValues();
  var n = 0;
  for (var i = 0; i < values.length; i++) {
    var t = values[i][0];
    if (t instanceof Date && Utilities.formatDate(t, tz, 'yyyy-MM-dd') === today) n++;
  }
  return n;
}

/** Utility: create or return a Drive folder by name */
function getOrCreateFolder_(folderName) {
  var it = DriveApp.getFoldersByName(folderName);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(folderName);
}

/** Convert dataURI (base64) to Blob */
function dataURItoBlob(dataURI) {
  var parts = dataURI.split(',');
  var m = parts[0].match(/data:([^;]+);base64/);
  var contentType = (m && m[1]) ? m[1] : 'image/png';
  return Utilities.newBlob(Utilities.base64Decode(parts[1]), contentType);
}

/** Kept from the old script, so existing menus or buttons still work. */
function getImages() {
  var headerId = "1Zz2L5OzdStL7zRBILjxohE1l8W5AN-6A";
  var bgId     = "1JAVo4FoHlt9NxgXdFeDE9_UQroOC_hGo";
  return {
    header: "data:image/png;base64," + Utilities.base64Encode(DriveApp.getFileById(headerId).getBlob().getBytes()),
    background: "data:image/png;base64," + Utilities.base64Encode(DriveApp.getFileById(bgId).getBlob().getBytes())
  };
}
