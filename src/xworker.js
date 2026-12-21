import { solveXCross } from './xcross.js';
onmessage = (e) => postMessage(solveXCross(...e.data));
