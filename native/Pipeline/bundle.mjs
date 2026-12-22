import {rolldown} from 'rolldown';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
mkdirSync('Assets/Resources/Baked',{recursive:true});
const bundle=await rolldown({input:'Pipeline/simulation.js'});
await bundle.write({format:'iife',file:'Assets/Resources/Baked/Rules.txt'});
await bundle.close();
