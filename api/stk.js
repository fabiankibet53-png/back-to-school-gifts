export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { phone, amount, giftName } = req.body || {};
    let msisdn = String(phone || '').replace(/\D/g, '');
    if (msisdn.startsWith('0')) msisdn = '254' + msisdn.slice(1);
    if (!/^254\d{9}$/.test(msisdn)) return res.status(400).json({ error: 'Invalid phone number' });
    const amt = Math.round(Number(amount));
    if (!amt || amt < 1) return res.status(400).json({ error: 'Invalid amount' });

    const key = process.env.MPESA_CONSUMER_KEY;
    const secret = process.env.MPESA_CONSUMER_SECRET;
    const shortcode = process.env.MPESA_SHORTCODE;
    const passkey = process.env.MPESA_PASSKEY;
    if (!key || !secret || !shortcode || !passkey) return res.status(500).json({ error: 'M-Pesa env variables missing' });

    const auth = Buffer.from(`${key}:${secret}`).toString('base64');
    const tokenRes = await fetch('https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials', {
      headers: { Authorization: `Basic ${auth}` }
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) return res.status(500).json({ error: 'Failed to get token', details: tokenData });

    const now = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const pad = n => String(n).padStart(2, '0');
    const timestamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth()+1)}${pad(now.getUTCDate())}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

    const stkRes = await fetch('https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenData.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: amt,
        PartyA: msisdn,
        PartyB: shortcode,
        PhoneNumber: msisdn,
        CallBackURL: 'https://back-to-school-gifts.vercel.app/api/callback',
        AccountReference: 'BackToSchool',
        TransactionDesc: giftName || 'Gift payment'
      })
    });
    const data = await stkRes.json();
    return res.status(stkRes.ok ? 200 : 400).json(data);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
