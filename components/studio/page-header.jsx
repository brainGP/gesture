import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export function PageHeader({title,backHref='/',backLabel,nextHref,nextLabel,links=[],children,heading=false}){
  return <header className={`studio-header ${links.length?'has-navigation':''}`}>
    <div className="studio-header-leading">{backHref&&<Link href={backHref} aria-label={backLabel||'Back'}><ArrowLeft size={17}/>{backLabel&&<span>{backLabel}</span>}</Link>}{!backHref&&<Link href="/" className="studio-brand">{title}</Link>}</div>
    {backHref&&(heading?<h1>{title}</h1>:<span className="studio-header-title">{title}</span>)}
    {links.length>0&&<nav aria-label="Main navigation">{links.map(link=><Link key={link.href} href={link.href} aria-current={link.active?'page':undefined}>{link.label}</Link>)}</nav>}
    <div className="studio-header-actions">{children}{nextHref&&<Link href={nextHref} aria-label={nextLabel||'Next'}>{nextLabel&&<span>{nextLabel}</span>}<ArrowRight size={17}/></Link>}</div>
  </header>;
}
