import type {HTMLAttributes,ReactNode} from 'react';
import Link from 'next/link';

type CardProps=HTMLAttributes<HTMLElement>&{children:ReactNode;href?:string};

export function Card({children,href,className='',...props}:CardProps){
 return <article {...props} className={`lp-card ${className}`.trim()} data-interactive={href?true:undefined}>
  {href?<Link prefetch={false} className="lp-card-link" href={href}>{children}</Link>:children}
 </article>;
}
