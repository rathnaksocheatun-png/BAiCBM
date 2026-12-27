'use strict';

const { BakongKHQR, khqrData, IndividualInfo } = require('bakong-khqr');
const QRCode = require('qrcode');
const { qrWithLogo } = require('./qr-logo');

const API_BASE = String(process.env.BAKONG_API_URL || 'https://api-bakong.nbc.gov.kh').replace(/\/+$/, '');
const TOKEN = String(process.env.BAKONG_TOKEN || '').trim();
const ACCOUNT_ID = String(process.env.BAKONG_ACCOUNT_ID || '').trim();
const MERCHANT_NAME = String(process.env.BAKONG_MERCHANT_NAME || 'BAiCBM').trim().slice(0, 25);
const MERCHANT_CITY = String(process.env.BAKONG_MERCHANT_CITY || 'PHNOM PENH').trim().slice(0, 15);
const QR_TTL_MS = 3 * 60 * 1000;

function configReady() {
  return Boolean(ACCOUNT_ID && TOKEN && MERCHANT_NAME && MERCHANT_CITY);
}

function toMajor(amountMinor, currency) {
  return currency === 'USD' ? amountMinor / 100 : amountMinor;
}

function toMinor(amount, currency) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * (currency === 'USD' ? 100 : 1));
}

async function generateDepositQR({ amountMinor, currency, billNumber }) {
  if (!configReady()) throw new Error('Bakong configuration is incomplete');
  if (!['USD', 'KHR'].includes(currency)) throw new Error('Unsupported currency');

  const expiresAt = Date.now() + QR_TTL_MS;
  const optionalData = {
    currency: currency === 'USD' ? khqrData.currency.usd : khqrData.currency.khr,
    amount: toMajor(amountMinor, currency),
    billNumber: String(billNumber).slice(0, 25),
    storeLabel: 'BAiCBM',
    terminalLabel: 'Wallet',
    purposeOfTransaction: 'Wallet top-up',
    expirationTimestamp: String(expiresAt)
  };
  const info = new IndividualInfo(ACCOUNT_ID, MERCHANT_NAME, MERCHANT_CITY, optionalData);
  const result = new BakongKHQR().generateIndividual(info);
  if (!result || result.status?.code !== 0 || !result.data?.qr || !result.data?.md5) {
    throw new Error(result?.status?.message || 'Bakong KHQR generation failed');
  }
  const qrImage = await qrWithLogo(QRCode, result.data.qr);
  return {
    qr: result.data.qr,
    md5: String(result.data.md5).toLowerCase(),
    qrImage,
    expiresAt: new Date(expiresAt).toISOString()
  };
}

async function checkTransactionByMD5(md5) {
  if (!TOKEN) throw new Error('Bakong token is not configured');
  if (!/^[a-f0-9]{32}$/i.test(String(md5))) throw new Error('Invalid payment hash');
  const response = await fetch(API_BASE + '/v1/check_transaction_by_md5', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ md5: String(md5).toLowerCase() }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) {
    let detail = '';
    try { detail = (await response.text()).replace(/\\s+/g, ' ').slice(0, 240); } catch (_) {}
    const err = new Error('Bakong API returned HTTP ' + response.status + (detail ? ': ' + detail : ''));
    err.status = response.status;
    const retryAfter = Number(response.headers.get('retry-after'));
    if (Number.isFinite(retryAfter) && retryAfter > 0) err.retryAfterMs = Math.min(retryAfter * 1000, 300000);
    throw err;
  }
  return response.json();
}

function validatePaidTransaction(apiResult, expected) {
  if (!apiResult || Number(apiResult.responseCode) !== 0 || !apiResult.data) return false;
  const data = apiResult.data;
  const toAccount = String(data.toAccountId || data.ToAccountId || '').trim().toLowerCase();
  const currency = String(data.currency || data.Currency || '').trim().toUpperCase();
  const paidMinor = toMinor(data.amount ?? data.Amount, currency);
  const hash = String(data.hash || data.Hash || '').trim().toLowerCase();
  if (!hash || !toAccount || toAccount !== ACCOUNT_ID.toLowerCase()) return false;
  if (expected.md5 && hash !== String(expected.md5).trim().toLowerCase()) return false;
  if (currency !== expected.currency || paidMinor !== Number(expected.amountMinor)) return false;
  return true;
}

module.exports = {
  configReady,
  generateDepositQR,
  checkTransactionByMD5,
  validatePaidTransaction,
  toMinor,
  toMajor,
  QR_TTL_MS
};
