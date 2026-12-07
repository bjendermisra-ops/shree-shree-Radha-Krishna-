import {TestCheckout} from './TestCheckout';
import {languageIndex, type Lang} from './content';
import {policies} from './policies';
import {localizedUrl} from './seo-locales';

export function TrustLinks({lang}:{lang:Lang}){
 const i=languageIndex[lang];
 return <nav className="trust-links" aria-label={['Temple and donation policies','मंदिर और दान नीतियाँ','मंदिर व देणगी धोरणे'][i]}>
 {Object.entries(policies).map(([path,p])=><a key={path} href={localizedUrl(path,lang)}>{p.title[i]}</a>)}</nav>;
}
export function TrustContact({lang}:{lang:Lang}){
 const i=languageIndex[lang];
 return <div className="trust-contact"><strong>LOK CHARITABLE TRUST</strong><p>{['Trust for Shree Shree Radha Krishna Chandra Mandir. Temple visitor address','श्री श्री राधा कृष्ण चंद्र मंदिर का न्यास। दर्शन का पता','श्री श्री राधा कृष्ण चंद्र मंदिराचा न्यास. दर्शनासाठी पत्ता'][i]} · 15 Number, Hadapsar, Pune, Maharashtra</p><a href="tel:+919119436809">+91 91194 36809</a> · <a href={localizedUrl('/contact',lang)}>{['Contact the temple','मंदिर से संपर्क','मंदिराशी संपर्क'][i]}</a></div>;
}
export function TrustPage({path,lang}:{path:string;lang:Lang}){
 const p=policies[path],i=languageIndex[lang];
 return <article className="wrap reading-width surface legal trust-page" id="donation-policies"><h1>{p.title[i]}</h1>
 {path==='/donate'&&<><p><a href="/seva/dono/">{['Explore all seva donation pages →','सभी सेवा दान पृष्ठ देखें →','सर्व सेवा देणगी पृष्ठे पहा →'][i]}</a></p><TestCheckout/></>}
 {p.paragraphs.map((t,n)=><p key={n}>{t[i]}</p>)}
 {path==='/privacy-policy'&&<p><a href="https://razorpay.com/privacy-policy/">Razorpay · {p.title[i]}</a></p>}
 <TrustContact lang={lang}/><p><small>{['Effective and last updated','लागू और अंतिम संशोधन','लागू व अंतिम सुधारणा'][i]} · 03/12/2026</small></p><TrustLinks lang={lang}/></article>;
}
