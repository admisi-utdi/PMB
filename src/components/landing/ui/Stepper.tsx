export type Step={title:string;description?:string};

export function Stepper({steps}:{steps:Step[]}){
 return <ol className="lp-stepper">
  {steps.map((step,index)=><li key={`${index}-${step.title}`}>
   <span className="lp-stepper-number" aria-hidden="true">{index+1}</span>
   <div><strong>{step.title}</strong>{step.description&&<p>{step.description}</p>}</div>
  </li>)}
 </ol>;
}
