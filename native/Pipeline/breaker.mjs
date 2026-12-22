// Hulls, floats and the lines on the water have to know how high it stands
// under them. A breaker is the same sum in C# as in breaker.hlsl, but for the
// suffixes, so the script is written from the shader.
import fs from 'node:fs';
export function breakerScript(){
  const sum=fs.readFileSync(new URL('./breaker.hlsl',import.meta.url),'utf8').trimEnd()
    .replace(/(?<![\w.])\d*\.\d+/g,'$&f')
    .replace(/^struct [^}]*/m,s=>'public '+s.replace(/float /g,'public float '))
    .replace(/^(\w+) (?=\w+\()/gm,'public static $1 ')
    .replace(/^(\s+Acre\w+ \w+);/gm,'$1=default;')
    .replace(/^(?=.)/gm,'        ');
  return `// Written by surfaces.mjs from breaker.hlsl. Change it there.
using Unity.Mathematics;
using static Unity.Mathematics.math;

namespace Acre
{
    static class Breaker
    {
${sum}
    }
}
`;
}
