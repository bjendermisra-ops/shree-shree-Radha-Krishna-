import {useRef,useState} from 'react';
import {languageIndex,type Lang} from './content';
import {localizedUrl} from './seo-locales';

const copy = {
 en:['Try a demo donation','Choose an amount to preview a sample acknowledgement. This demo collects no money or donor details.','Amount in INR','Preview acknowledgement','Sample acknowledgement','Temple donation','Payment received','Demo only · No payment or tax receipt','Change amount','Print sample','Donation policy','Refund and cancellation','Total payable now'],
 hi:['दान का डेमो देखें','नमूना पावती देखने के लिए राशि चुनें। इस डेमो में पैसे या दाता की निजी जानकारी नहीं ली जाती।','राशि रुपये में','नमूना पावती देखें','नमूना पावती','मंदिर दान','प्राप्त राशि','केवल डेमो · भुगतान या कर रसीद नहीं','राशि बदलें','नमूना प्रिंट करें','दान नीति','रिफंड और रद्दीकरण','अभी देय राशि'],
 mr:['देणगीचा डेमो पाहा','नमुना पोचपावती पाहण्यासाठी रक्कम निवडा. या डेमोमध्ये पैसे किंवा देणगीदाराची वैयक्तिक माहिती घेतली जात नाही.','रक्कम रुपयांत','नमुना पोचपावती पाहा','नमुना पोचपावती','मंदिर देणगी','प्राप्त रक्कम','केवळ डेमो · पेमेंट किंवा करपावती नाही','रक्कम बदला','नमुना छापा','देणगी धोरण','परतावा आणि रद्द करणे','आता देय रक्कम']
};
export function DonationDemo({lang}:{lang:Lang}){
 const t=copy[lang],i=languageIndex[lang];
 const [amount,setAmount]=useState('101'),[sample,setSample]=useState<number|null>(null);
 const amountInput=useRef<HTMLInputElement>(null);
 const money=(value:number)=>new Intl.NumberFormat(lang+'-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(value);
 return <section className="donation-demo" id="demo"><h2>{t[0]}</h2><p>{t[1]}</p>
 {sample===null?<form onSubmit={e=>{e.preventDefault();const n=Number(new FormData(e.currentTarget).get('amount'));if(Number.isFinite(n)&&n>=1&&n<=100000){setAmount(String(n));setSample(n);}}}>
 <div className="demo-presets">{[101,501,1001].map(n=><button type="button" key={n} aria-pressed={Number(amount)===n} onClick={()=>{if(amountInput.current)amountInput.current.value=String(n);setAmount(String(n));}}>₹{n}</button>)}</div>
 <label>{t[2]}<input ref={amountInput} name="amount" required type="number" min="1" max="100000" step=".01" defaultValue={sample===null?amount:undefined} onChange={e=>setAmount(e.target.value)}/></label>
 <p>{t[12]} <strong>{money(0)}</strong></p>
 <button className="button" type="submit">{t[3]}</button></form>:
 <div><div className="demo-sample" role="status"><h3>{t[4]}</h3><strong>LOK CHARITABLE TRUST</strong><p>Shree Shree Radha Krishna Chandra Mandir</p>
 <p>{['Illustrative amount','उदाहरण राशि','उदाहरण रक्कम'][i]} · {money(sample)}<br/>{t[5]} · INR<br/>{t[6]} · {money(0)}</p><strong>{t[7]}</strong></div>
 <div className="demo-presets"><button onClick={()=>setSample(null)}>{t[8]}</button><button onClick={()=>window.print()}>{t[9]}</button></div></div>}
 <p><a href={localizedUrl('/donation-policy',lang)}>{t[10]}</a> · <a href={localizedUrl('/refund-and-cancellation',lang)}>{t[11]}</a></p></section>;
}
