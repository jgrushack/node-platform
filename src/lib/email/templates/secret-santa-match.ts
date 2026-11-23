/**
 * Secret Santa — sent to each giver right after the draw. Names the person
 * they're giving to and links to the dashboard for the wishlist + address
 * (the address is never put in email).
 */
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function secretSantaMatchEmail({
  firstName,
  recipientName,
  budgetDollars,
  pageUrl,
}: {
  firstName: string;
  recipientName: string;
  budgetDollars: number;
  pageUrl: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your NODE Secret Santa match</title>
  <link href="https://fonts.googleapis.com/css2?family=Exo+2:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @font-face { font-family: 'SciFied'; src: url('https://www.node.family/fonts/SciFied.ttf') format('truetype'); }
    @font-face { font-family: 'Neuropol'; src: url('https://www.node.family/fonts/Neuropol.otf') format('opentype'); }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#0F0120;font-family:'Exo 2',Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0F0120;">
    <tr><td align="center" style="padding:40px 16px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
        <tr>
          <td align="center" style="padding:32px 32px 8px;">
            <p style="margin:0;font-family:'SciFied','Exo 2',Arial,sans-serif;font-size:16px;letter-spacing:4px;color:#F9EDD8;text-transform:uppercase;">NODE Secret Santa</p>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:16px 32px 32px;">
            <p style="margin:0;font-family:'Neuropol','Exo 2',Arial,sans-serif;font-size:34px;line-height:1.15;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#FF3399;">
              You&rsquo;ve got<br/>your match
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:32px;background-color:#1a0a2e;border-radius:16px;border:1px solid rgba(249,0,119,0.2);">
            <p style="margin:0 0 16px;font-size:18px;line-height:1.6;color:#F9EDD8;">Hey ${esc(firstName)},</p>
            <p style="margin:0 0 8px;font-size:16px;line-height:1.7;color:#F9EDD8;">This year you&rsquo;re Secret Santa for</p>
            <p style="margin:0 0 24px;font-size:26px;line-height:1.3;font-weight:700;color:#FFB800;">${esc(recipientName)}</p>
            <p style="margin:0 0 24px;font-size:16px;line-height:1.7;color:#F9EDD8;">
              Their wishlist and shipping address are waiting on your Secret Santa page. Budget is about <strong>$${budgetDollars}</strong>. Keep it secret, mail it soon, and hit &ldquo;Mark as shipped&rdquo; once it&rsquo;s on its way.
            </p>
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
              <tr><td align="center" style="border-radius:12px;background:linear-gradient(135deg,#F90077,#FF3399,#FFB800);">
                <a href="${pageUrl}" target="_blank" style="display:inline-block;padding:14px 40px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:1px;">See their wishlist</a>
              </td></tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px 0;">
            <p style="margin:0 0 8px;font-size:14px;color:#F9EDD8;text-align:center;opacity:0.7;">node &mdash; a network of dreamers &amp; explorers</p>
            <p style="margin:0;font-size:12px;color:#F9EDD8;text-align:center;opacity:0.4;">Gifting is a principle. So is radical self-reliance &mdash; don&rsquo;t forget the tape.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
