/**
 * VINATECH POOL - Backend tiếp nhận Form Báo Giá (Google Apps Script)
 * Tích hợp: Google Sheets + Email + Telegram + Zalo OA + Facebook Messenger
 * 
 * Hướng dẫn nhanh:
 * 1. Tạo 1 Google Sheet mới -> Extensions -> Apps Script -> dán toàn bộ code này vào.
 * 2. Điền các thông số vào phần CONFIG bên dưới (kênh nào chưa dùng có thể để trống '').
 * 3. Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone.
 * 4. Copy Web App URL dán vào biến QUOTE_API_URL trong file index.html.
 */

const CONFIG = {
  // 1. GOOGLE SHEETS (Để trống nếu dùng chính file Sheet đang gắn Script này)
  SHEET_NAME: 'KhachHangBaoGia',

  // 2. EMAIL THÔNG BÁO (Ngăn cách nhiều email bằng dấu phẩy)
  ADMIN_EMAILS: 'info@vinatechpool.com, daiduong333@gmail.com',
  EMAIL_SUBJECT_PREFIX: '[VINATECH POOL] Yêu cầu báo giá mới từ',

  // 3. TELEGRAM BOT (Lấy token từ @BotFather, chat_id từ @userinfobot hoặc getUpdates)
  TELEGRAM_BOT_TOKEN: '', // VD: '7123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
  TELEGRAM_CHAT_ID: '',   // VD: '-1001234567890' (nhóm) hoặc '123456789' (cá nhân)

  // 4. ZALO OA API v3 (Tùy chọn - Cần Zalo OA đã xác thực)
  // Lưu ý: Access Token Zalo OA hết hạn sau 25 giờ. Để chạy dài hạn, nên điền thêm APP_ID, SECRET_KEY, REFRESH_TOKEN
  ZALO_OA_ACCESS_TOKEN: '',
  ZALO_ADMIN_USER_ID: '',   // User ID của sale/admin đã quan tâm (Follow) OA
  ZALO_APP_ID: '',
  ZALO_SECRET_KEY: '',
  ZALO_REFRESH_TOKEN: '',

  // 5. FACEBOOK MESSENGER (Tùy chọn - Cần Fanpage & App có quyền pages_messaging)
  FB_PAGE_ACCESS_TOKEN: '',
  FB_ADMIN_PSID: '',        // Page-Scoped ID của admin đã nhắn tin với Fanpage trong 24h

  // 6. WEBHOOK TRUNG GIAN (Tùy chọn: Make.com / n8n / Zapier / Lark / CRM khác)
  CUSTOM_WEBHOOK_URL: ''
};

/**
 * Xử lý HTTP POST từ form trên website
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ success: false, message: 'Dữ liệu gửi lên không hợp lệ.' });
    }

    const data = JSON.parse(e.postData.contents);

    // Chống spam bằng Honeypot (bot tự điền vào trường ẩn)
    if (data.website_url && String(data.website_url).trim() !== '') {
      return jsonResponse({ success: true, message: 'Đã ghi nhận.' });
    }

    const name = sanitizeText(data.name, 100);
    const phone = sanitizeText(data.phone, 20);
    const subject = sanitizeText(data.subject, 200) || 'Tư vấn & Báo giá hồ bơi trọn gói';
    const note = sanitizeText(data.note, 1000);
    const pageUrl = sanitizeText(data.pageUrl, 300);

    if (!name || !phone) {
      return jsonResponse({ success: false, message: 'Vui lòng nhập đầy đủ họ tên và số điện thoại.' });
    }

    if (data.consent !== true) {
      return jsonResponse({ success: false, message: 'Vui lòng đồng ý xử lý dữ liệu cá nhân trước khi gửi.' });
    }

    const now = new Date();
    const createdAt = Utilities.formatDate(now, 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm:ss');
    const consentAt = sanitizeText(data.consentAt, 40) || now.toISOString();
    const consentVersion = sanitizeText(data.consentVersion, 30) || '2026-12-20';
    const consentPurpose = sanitizeText(data.consentPurpose, 80) || 'tu_van_bao_gia';

    const lead = {
      createdAt,
      name,
      phone,
      subject,
      note,
      pageUrl,
      consent: true,
      consentAt,
      consentVersion,
      consentPurpose
    };

    // Chạy tuần tự từng kênh (lỗi 1 kênh không làm hỏng các kênh khác)
    const results = {
      sheet: safeRun(() => saveToGoogleSheet(lead)),
      email: safeRun(() => sendEmailNotification(lead)),
      telegram: safeRun(() => sendTelegramNotification(lead)),
      zalo: safeRun(() => sendToZaloOA(lead)),
      messenger: safeRun(() => sendToMessenger(lead)),
      webhook: safeRun(() => sendToCustomWebhook(lead))
    };

    return jsonResponse({
      success: true,
      message: 'Gửi yêu cầu thành công!',
      channels: results
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      message: 'Lỗi xử lý máy chủ: ' + err.message
    });
  }
}

/**
 * Kiểm tra nhanh khi mở URL Web App trên trình duyệt
 */
function doGet() {
  return jsonResponse({
    status: 'ok',
    service: 'VINATECH POOL Lead Webhook'
  });
}

// ==================== 1. LƯU VÀO GOOGLE SHEETS ====================
function saveToGoogleSheet(lead) {
  const HEADERS = [
    'Thời gian',
    'Trạng thái',
    'Họ và tên',
    'Số điện thoại / Zalo',
    'Nhu cầu quan tâm',
    'Ghi chú / Thông số dự toán',
    'Nguồn trang',
    'Đồng ý (PDPD)',
    'Thời điểm đồng ý',
    'Phiên bản chính sách',
    'Mục đích xử lý'
  ];

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#0284C7').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < HEADERS.length) {
    const startCol = sheet.getLastColumn() + 1;
    const missing = HEADERS.slice(startCol - 1);
    sheet.getRange(1, startCol, 1, missing.length)
      .setValues([missing])
      .setFontWeight('bold')
      .setBackground('#0284C7')
      .setFontColor('#FFFFFF');
  }

  // Thêm dấu ' trước số điện thoại để Google Sheets giữ nguyên số 0 ở đầu
  sheet.appendRow([
    lead.createdAt,
    'Mới',
    lead.name,
    "'" + lead.phone,
    lead.subject,
    lead.note,
    lead.pageUrl,
    lead.consent ? 'Đã đồng ý' : 'Chưa đồng ý',
    lead.consentAt,
    lead.consentVersion,
    lead.consentPurpose
  ]);

  return 'saved';
}

// ==================== 2. GỬI EMAIL THÔNG BÁO ====================
function sendEmailNotification(lead) {
  if (!CONFIG.ADMIN_EMAILS) return 'skipped';

  const subject = `${CONFIG.EMAIL_SUBJECT_PREFIX} ${lead.name} (${lead.phone})`;
  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0c4a6e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">VINATECH POOL - Yêu Cầu Báo Giá Mới</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #99f6e4;">Thời gian: ${escapeHtml(lead.createdAt)}</p>
      </div>
      <div style="padding: 20px 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
        <p><strong>Khách hàng:</strong> ${escapeHtml(lead.name)}</p>
        <p><strong>SĐT / Zalo:</strong> <a href="tel:${escapeHtml(lead.phone)}" style="color: #0284c7; font-weight: bold;">${escapeHtml(lead.phone)}</a></p>
        <p><strong>Nhu cầu:</strong> ${escapeHtml(lead.subject)}</p>
        <p><strong>Ghi chú / Dự toán:</strong><br>${escapeHtml(lead.note || 'Không có ghi chú').replace(/\n/g, '<br>')}</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;">
        <p style="font-size: 12px; color: #64748b;">Gửi từ: ${escapeHtml(lead.pageUrl || 'Website Demo')}</p>
      </div>
    </div>
  `;

  MailApp.sendEmail({
    to: CONFIG.ADMIN_EMAILS,
    subject: subject,
    htmlBody: htmlBody
  });

  return 'sent';
}

// ==================== 3. GỬI THÔNG BÁO TELEGRAM ====================
function sendTelegramNotification(lead) {
  if (!CONFIG.TELEGRAM_BOT_TOKEN || !CONFIG.TELEGRAM_CHAT_ID) return 'skipped';

  const text = [
    `<b>🏊 YÊU CẦU BÁO GIÁ MỚI - VINATECH POOL</b>`,
    `⏰ <b>Thời gian:</b> ${escapeHtml(lead.createdAt)}`,
    `👤 <b>Khách hàng:</b> ${escapeHtml(lead.name)}`,
    `📞 <b>SĐT / Zalo:</b> <code>${escapeHtml(lead.phone)}</code>`,
    `📌 <b>Nhu cầu:</b> ${escapeHtml(lead.subject)}`,
    `📝 <b>Ghi chú:</b> ${escapeHtml(lead.note || 'Không có')}`,
    `🔗 <b>Mở Zalo khách:</b> https://zalo.me/${encodeURIComponent(lead.phone.replace(/\D/g, ''))}`
  ].join('\n');

  const url = `https://api.telegram.org/bot${CONFIG.TELEGRAM_BOT_TOKEN}/sendMessage`;
  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      chat_id: CONFIG.TELEGRAM_CHAT_ID,
      text: text,
      parse_mode: 'HTML',
      disable_web_page_preview: true
    }),
    muteHttpExceptions: true
  });

  const result = JSON.parse(resp.getContentText());
  if (!result.ok) throw new Error(result.description || 'Telegram API error');
  return 'sent';
}

// ==================== 4. GỬI THÔNG BÁO QUA ZALO OA API v3 ====================
function sendToZaloOA(lead) {
  if (!CONFIG.ZALO_ADMIN_USER_ID) return 'skipped';

  const accessToken = getZaloAccessToken();
  if (!accessToken) return 'skipped';

  const messageText =
    `[VINATECH POOL] Khách hàng mới:\n` +
    `- Tên: ${lead.name}\n` +
    `- SĐT: ${lead.phone}\n` +
    `- Nhu cầu: ${lead.subject}\n` +
    `- Ghi chú: ${lead.note || 'Không có'}\n` +
    `- Lúc: ${lead.createdAt}`;

  const resp = UrlFetchApp.fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
    method: 'post',
    headers: {
      'access_token': accessToken
    },
    contentType: 'application/json',
    payload: JSON.stringify({
      recipient: { user_id: CONFIG.ZALO_ADMIN_USER_ID },
      message: { text: messageText }
    }),
    muteHttpExceptions: true
  });

  const data = JSON.parse(resp.getContentText());
  if (data.error !== 0) throw new Error(data.message || 'Zalo OA error ' + data.error);
  return 'sent';
}

/**
 * Lấy Access Token Zalo OA (tự động refresh nếu cấu hình đủ APP_ID + SECRET_KEY + REFRESH_TOKEN)
 */
function getZaloAccessToken() {
  const props = PropertiesService.getScriptProperties();
  const cachedToken = props.getProperty('ZALO_ACCESS_TOKEN');
  const expiresAt = Number(props.getProperty('ZALO_EXPIRES_AT') || 0);

  if (cachedToken && Date.now() < expiresAt - 60000) {
    return cachedToken;
  }

  const refreshToken = props.getProperty('ZALO_REFRESH_TOKEN') || CONFIG.ZALO_REFRESH_TOKEN;
  if (CONFIG.ZALO_APP_ID && CONFIG.ZALO_SECRET_KEY && refreshToken) {
    const resp = UrlFetchApp.fetch('https://oauth.zaloapp.com/v4/oa/access_token', {
      method: 'post',
      headers: {
        'secret_key': CONFIG.ZALO_SECRET_KEY
      },
      payload: {
        refresh_token: refreshToken,
        app_id: CONFIG.ZALO_APP_ID,
        grant_type: 'refresh_token'
      },
      muteHttpExceptions: true
    });
    const tokenData = JSON.parse(resp.getContentText());
    if (tokenData.access_token) {
      props.setProperty('ZALO_ACCESS_TOKEN', tokenData.access_token);
      props.setProperty('ZALO_EXPIRES_AT', String(Date.now() + Number(tokenData.expires_in || 86400) * 1000));
      if (tokenData.refresh_token) {
        props.setProperty('ZALO_REFRESH_TOKEN', tokenData.refresh_token);
      }
      return tokenData.access_token;
    }
  }

  return CONFIG.ZALO_OA_ACCESS_TOKEN || '';
}

// ==================== 5. GỬI THÔNG BÁO QUA FACEBOOK MESSENGER ====================
function sendToMessenger(lead) {
  if (!CONFIG.FB_PAGE_ACCESS_TOKEN || !CONFIG.FB_ADMIN_PSID) return 'skipped';

  const messageText =
    `🏊 VINATECH POOL - Yêu cầu báo giá mới\n` +
    `• Khách: ${lead.name}\n` +
    `• SĐT: ${lead.phone}\n` +
    `• Nhu cầu: ${lead.subject}\n` +
    `• Ghi chú: ${lead.note || 'Không có'}\n` +
    `• Thời gian: ${lead.createdAt}`;

  const url = `https://graph.facebook.com/v19.0/me/messages?access_token=${encodeURIComponent(CONFIG.FB_PAGE_ACCESS_TOKEN)}`;
  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      recipient: { id: CONFIG.FB_ADMIN_PSID },
      messaging_type: 'UPDATE',
      message: { text: messageText }
    }),
    muteHttpExceptions: true
  });

  const data = JSON.parse(resp.getContentText());
  if (data.error) throw new Error(data.error.message || 'Messenger API error');
  return 'sent';
}

// ==================== 6. WEBHOOK TRUNG GIAN (MAKE / N8N / CRM) ====================
function sendToCustomWebhook(lead) {
  if (!CONFIG.CUSTOM_WEBHOOK_URL) return 'skipped';

  const resp = UrlFetchApp.fetch(CONFIG.CUSTOM_WEBHOOK_URL, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(lead),
    muteHttpExceptions: true
  });

  if (resp.getResponseCode() >= 400) {
    throw new Error('Webhook HTTP ' + resp.getResponseCode());
  }
  return 'sent';
}

// ==================== TIỆN ÍCH HỖ TRỢ ====================
function safeRun(fn) {
  try {
    return fn();
  } catch (err) {
    Logger.log(err);
    return 'error: ' + err.message;
  }
}

function sanitizeText(val, maxLen) {
  if (val === null || val === undefined) return '';
  return String(val).trim().slice(0, maxLen);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
