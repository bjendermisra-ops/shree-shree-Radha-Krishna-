// Server-generated acknowledgement. Only call after provider verification.
const esc=s=>String(s??'').replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&');
export function acknowledgementPdf(r,test=false){
 if(!r||r.state!=='confirmed'||!Number.isSafeInteger(r.amount)||r.amount<100||!/^pay_[A-Za-z0-9]+$/.test(r.reference||'')||!r.acknowledgement)throw new Error('Unconfirmed donation');
 const amount='INR '+(r.amount/100).toFixed(2),when=Number.isFinite(r.paidAt)?new Date(r.paidAt*1000).toISOString().replace('T',' ').slice(0,19)+' UTC':'Not available';
 let content='0.98 0.96 0.92 rg 0 0 595 842 re f\n0.27 0.15 0.11 rg 0 650 595 192 re f\n';
 function line(s,x,y,size,color='0.17 0.11 0.08',font='F1'){content+=color+' rg BT /'+font+' '+size+' Tf '+x+' '+y+' Td ('+esc(s)+') Tj ET\n';}
 line('LOK CHARITABLE TRUST',42,790,24,'1 1 1','F2');
 line('Shree Shree Radha Krishna Chandra Mandir',42,755,15,'1 1 1');
 line(test?'TEST ONLY - SIMULATED PAYMENT':'DONATION ACKNOWLEDGEMENT',42,700,18,'1 0.86 0.58','F2');
 line(amount,42,596,38,'0.13 0.43 0.26','F2');
 line('Payment verified by the temple server',42,565,13);
 const rows=[['Purpose',r.purpose],['Payment reference',r.reference],['Acknowledgement',r.acknowledgement],['Payment method',r.paymentMethod||'Not available'],['Payment date',when],['Status','Captured / verified']];
 let y=510;for(const [k,v] of rows){line(k,42,y,11,'0.42 0.32 0.23','F2');line(v,42,y-19,15);content+='0.87 0.82 0.73 RG 42 '+(y-29)+' m 553 '+(y-29)+' l S\n';y-=58;}
 line(test?'No real money was collected. This is not a donation receipt.':'Thank you for your contribution. Hare Krishna.',42,120,12);
 line('This acknowledgement is not an income-tax / 80G certificate.',42,94,10);
 line('Issued from the server-verified payment record.',42,74,10);
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>','<< /Length '+Buffer.byteLength(content)+' >>\nstream\n'+content+'endstream'];
 let out='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(out));out+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const at=Buffer.byteLength(out);out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+at+'\n%%EOF\n';return Buffer.from(out,'ascii');
}
export function sendAcknowledgement(res,r,test=false){if(r?.state!=='confirmed')return res.status(409).json({state:'not_confirmed'});const pdf=acknowledgementPdf(r,test);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="'+(test?'TEST-':'')+'donation-'+r.reference+'.pdf"');res.setHeader('Cache-Control','no-store');return res.status(200).end(pdf);}
