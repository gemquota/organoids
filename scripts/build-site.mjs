import {cp,mkdir,rm,stat} from 'node:fs/promises';
import {resolve} from 'node:path';

const root=process.cwd();
const out=resolve(root,'dist');
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});

const files=[
  ['accretion.html','index.html'],
  ['profiler.html','profiler.html'],
  ['gpu-profiler.html','gpu-profiler.html'],
  ['hitchhikers-guide.html','hitchhikers-guide.html'],
  ['lipid-origin.html','lipid-origin.html']
];
for(const [source,destination] of files){
  const from=resolve(root,source),to=resolve(out,destination);
  const info=await stat(from).catch(()=>null);
  if(!info?.isFile())throw new Error('Required site entrypoint is missing: '+source);
  await cp(from,to);
}
for(const directory of ['src']){
  const from=resolve(root,directory);
  const info=await stat(from).catch(()=>null);
  if(!info?.isDirectory())throw new Error('Required site directory is missing: '+directory);
  await cp(from,resolve(out,directory),{recursive:true});
}
await mkdir(resolve(out,'assets'),{recursive:true});
await cp(resolve(root,'assets/atlas'),resolve(out,'assets/atlas'),{recursive:true});
await import('node:fs/promises').then(({writeFile})=>writeFile(resolve(out,'.nojekyll'),''));
console.log('Built static Organoids site in dist/');
