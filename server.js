require('dotenv').config();
const express = require('express');
const nodemailer = require('nodemailer');
const path = require('path');

const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// 送信先メールアドレス設定
const RECIPIENTS = {
  minamigawa: {
    name: '南川',
    email: 'minamigawa@sawada-co-ltd.co.jp',
  },
  morishita: {
    name: '森下',
    email: 'morishita@sawada-co-ltd.co.jp',
  },
  mae: {
    name: 'MAE',
    email: 'MaeYANG@sawada-co-ltd.co.jp',
  },
};

// SMTPトランスポーター設定
function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    tls: {
      rejectUnauthorized: false,
    },
  });
}

// メール送信API
app.post('/api/send-email', async (req, res) => {
  try {
    const { recipient, pdfBase64, formData } = req.body;

    if (!recipient || !pdfBase64) {
      return res.status(400).json({ error: 'パラメータが不足しています' });
    }

    const recipientInfo = RECIPIENTS[recipient];
    if (!recipientInfo) {
      return res.status(400).json({ error: '無効な送信先です' });
    }

    // SMTP設定チェック
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      return res.status(500).json({
        error: 'SMTP設定が未完了です。.envファイルを確認してください。',
        detail: 'SMTP_HOST, SMTP_USER, SMTP_PASS を設定してください',
      });
    }

    const transporter = createTransporter();
    const pdfBuffer = Buffer.from(pdfBase64, 'base64');

    const today = new Date();
    const dateStr = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const orderNo = formData?.orderNo || dateStr;

    const bodyText = [
      `${recipientInfo.name} 様`,
      '',
      '社内オーダー書をお送りします。',
      '添付のPDFをご確認ください。',
      '',
      '─────────────────────',
      `請求先名称　　: ${formData?.billingName || '－'}`,
      `請求先コード　: ${formData?.billingCode || '－'}`,
      `オーダーNo　　: ${formData?.orderNo || '－'}`,
      `担当者名　　　: ${formData?.staffName || '－'}`,
      `納品先　　　　: ${formData?.deliveryName || '－'}`,
      `品番・商品名　: ${formData?.productName || '－'}`,
      `数量(kg)　　　: ${formData?.quantity || '－'}`,
      '─────────────────────',
    ].join('\n');

    const mailOptions = {
      from: `"社内オーダー書" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
      to: recipientInfo.email,
      subject: `【社内オーダー書】${formData?.billingName || ''} オーダーNo: ${orderNo}`,
      text: bodyText,
      attachments: [
        {
          filename: `社内オーダー書_${orderNo}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    };

    await transporter.sendMail(mailOptions);
    console.log(`[${new Date().toISOString()}] メール送信成功 → ${recipientInfo.name} (${recipientInfo.email})`);
    res.json({ success: true, message: `${recipientInfo.name}にメールを送信しました` });
  } catch (error) {
    console.error('メール送信エラー:', error.message);
    res.status(500).json({ error: `メール送信に失敗しました: ${error.message}` });
  }
});

// ヘルスチェック
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    smtp: !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
    timestamp: new Date().toISOString(),
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`========================================`);
  console.log(`  社内オーダー書 サーバー起動`);
  console.log(`  http://localhost:${PORT}`);
  console.log(`========================================`);
  if (!process.env.SMTP_HOST) {
    console.warn('  ⚠ SMTP設定が未完了です。.envファイルを設定してください');
  } else {
    console.log(`  ✓ SMTP: ${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587}`);
  }
});
