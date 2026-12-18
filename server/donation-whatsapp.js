// Receipt sharing is user-initiated. Never send automatically or store the checkout phone.
export function receiptMobile(contact){
 if(typeof contact!=='string')return null;
 const match=/^(?:\+91|91)?([6-9]\d{9})$/.exec(contact.trim());
 return match?'91'+match[1]:null;
}
export function receiptRecipient(contact){const mobile=receiptMobile(contact);return mobile?mobile.slice(-4):undefined;}
export function whatsappAcknowledgement(result,contact,test=false){
 const mobile=receiptMobile(contact);
 if(!mobile||result?.state!=='confirmed'||result.refundedAmount!==0||!Number.isSafeInteger(result.amount)||result.amount<100||!(test?/^TEST-plink_[A-Za-z0-9]+$/:/^DON-plink_[A-Za-z0-9]+$/).test(result.acknowledgement||''))return null;
 const amount=(result.amount/100).toFixed(2),lines=['Hare Krishna! 🙏','Shree Shree Radha Krishna Chandra Mandir','LOK CHARITABLE TRUST',test?'TEST ONLY - No money collected. Not a donation receipt.':'Donation acknowledgement (payment verified)',...(result.donorName?['Name: '+result.donorName]:[]),'Amount: INR '+amount,'Seva: '+result.purpose,'Acknowledgement: '+result.acknowledgement,test?'TEST ONLY':'Thank you for your contribution.'];
 const url=new URL('https://api.whatsapp.com/send');url.searchParams.set('phone',mobile);url.searchParams.set('text',lines.join('\n'));return url.href;
}
