import { Booking, depositBack, dueOf, Fact, KIND_LABEL, totalOf } from './data/bookings';
import { dateLabel, rupees } from './pricing';

const SIGNS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Names, notes and addresses are typed by people, so they never count as HTML. */
const safe = (text: string) => text.replace(/[&<>"']/g, sign => SIGNS[sign]);
const row = ([label, value]: Fact) => `<tr><td>${safe(label)}</td><td class="end">${safe(value)}</td></tr>`;

/** One page, without pictures or scripts. */
export function billHtml(b: Booking, customer: string) {
  const facts: Fact[] = [
    ['Number', b.id],
    ['Date', `${dateLabel(new Date(b.createdAt))} ${new Date(b.createdAt).getFullYear()}`],
    ['Customer', customer],
    ['Address', b.address],
    ...(b.vendor ? [['Vendor', b.vendor] as Fact] : []),
    ...(b.payment ? [['Payment', b.payment] as Fact] : []),
  ];
  const due = dueOf(b);
  const deposit = depositBack(b);
  const sums: Fact[] = [
    ...(b.paid > 0 ? [['Paid', rupees(b.paid)] as Fact] : []),
    // With cash the vendor gives it back, and nobody writes that down.
    ...(deposit > 0 && !b.refunded ? [['Deposit given back', rupees(deposit)] as Fact] : []),
    ...(b.refunded > 0 ? [['Returned to you', rupees(b.refunded)] as Fact] : []),
    ...(due > 0 ? [['Still to pay', rupees(due)] as Fact] : []),
  ];
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safe(b.id)}</title><style>
body{font-family:sans-serif;color:#1d2b20;font-size:13px;margin:24px}
h1{color:#14532d;font-size:24px;margin:0}p{color:#5b6b5f;margin:4px 0 20px}h2{font-size:16px;margin:24px 0 6px}
table{width:100%;border-collapse:collapse}td{padding:7px 0;border-bottom:1px solid #dfe6dc;vertical-align:top}
.end{text-align:right;padding-left:24px}.total td{font-weight:bold;font-size:16px}
</style></head><body><h1>Agro Total</h1><p>Bill, ${safe(KIND_LABEL[b.kind])}</p>
<table>${facts.map(row).join('')}</table>
<h2>${safe(b.title)}</h2>
<table>${b.bill.map(l => row([l.label, rupees(l.amount)])).join('')}
<tr class="total"><td>Total</td><td class="end">${rupees(totalOf(b))}</td></tr>${sums.map(row).join('')}</table>
</body></html>`;
}
