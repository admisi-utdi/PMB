import type {HTMLAttributes,ReactNode} from 'react';

type BadgeProps=HTMLAttributes<HTMLSpanElement>&{
 variant?:'tes'|'tanpa-tes'|'beasiswa'|'baru';
 children:ReactNode;
};

export function Badge({variant='baru',children,className='',...props}:BadgeProps){
 return <span {...props} className={`lp-badge lp-badge-${variant} ${className}`.trim()}>{children}</span>;
}
