// Regenerate using: node tools/plot.mjs > /tmp/experiment.svg
// inkscape /tmp/experiment.svg -o docs/experiment.png
// Text uses the open typefaces Lora and Inter.
import { flipProbability, stochasticError, coherentError } from '../docs/js/physics.js';
const p = flipProbability(0.999);
const x = n => 588+n*7.6;
const y = f => 442-f*310;
const cream='#f5f8ff', amber='#ffcc57', blue='#88e6fc', soft='#c0d9ee', grid='#47709a';
const line = (x1,y1,x2,y2,color,w=1,dash='') => '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>';
const label=(text,X,Y,size,fill=cream,weight=400,anchor='start',font='Inter')=>'<text font-family="'+font+'" x="'+X+'" y="'+Y+'" font-weight="'+weight+'" text-anchor="'+anchor+'" font-size="'+size+'" fill="'+fill+'">'+text+'</text>';
const path=(fn,col)=>'<path fill="none" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" stroke="'+col+'" d="'+Array.from({length:101},(_,n)=>(n===0?'M':'L')+x(n).toFixed(2)+' '+y(fn(n,p)).toFixed(2)).join(' ')+'"/>';
const dot=(fn,col)=>'<circle cx="'+x(40)+'" cy="'+y(fn(40,p))+'" r="9" stroke="#103763" stroke-width="3" fill="'+col+'"/>';
const percent=fn=>(fn(40,p)*100).toFixed(2)+'%';
const parts=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 580" width="1440" height="580"><title>Wrong readout probability for repeated X gates at 99.9% average fidelity</title><rect width="1440" height="580" fill="#113c67"/>'];
parts.push(label('A YEAR IN QUBITS     /     2026',62,68,20,soft,700),label('After 40 gates',60,147,54,cream,400,'start','Lora'),label('Same 99.9% average fidelity',62,192,26),label(percent(coherentError),60,290,70,amber,600),label('Fixed overrotation',62,333,27),label(percent(stochasticError),60,424,70,blue,600),label('Random flips',62,467,27),label('One qubit  /  Synthetic X gate errors',62,543,20,soft));
parts.push(label('Probability of a wrong readout',588,69,27,cream,600));
for(const v of [0,.25,.5,.75,1])parts.push(line(x(0),y(v),x(100),y(v),grid,1.4),label((v*100)+'%',x(0)-18,y(v)+7,22,soft,500,'end'));
for(const n of [0,20,40,60,80,100])parts.push(line(x(n),132,x(n),442,n===40?cream:grid,n===40?2:1,n===40?'7 8':'0'),label(n,x(n),485,23,n===40?cream:soft,n===40?750:400,'middle'));
parts.push(path(stochasticError,blue),path(coherentError,amber),dot(stochasticError,blue),dot(coherentError,amber), label('Number of X gates',968,545,24,cream,500,'middle'),'</svg>');
console.log(parts.join('\n'));
