import {RplWorkspace} from '@/components/rpl/RplWorkspace';
import {KaprodiAccessAdmin} from '@/components/rpl/KaprodiAccessAdmin';
import styles from './page.module.css';
import {RplCatalogAdmin} from '@/components/rpl/RplCatalogAdmin';
import {RplDocRulesAdmin} from '@/components/rpl/RplDocRulesAdmin';
export default function Page() { return <><RplWorkspace peran="admisi"/><div className={`v2-main ${styles.setup}`}><KaprodiAccessAdmin/><RplCatalogAdmin/><RplDocRulesAdmin/></div></>; }

