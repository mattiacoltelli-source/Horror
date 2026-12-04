#!/usr/bin/env node
// Compare two committed game versions with the CURRENT acquisition tool/catalog.
// Detached disposable worktrees; no checkout/reset of the user's working tree.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {args}=require('./run.cjs');
async function main(){
 const options=args(process.argv.slice(2)),repo=path.resolve(__dirname,'../..'),out=path.resolve(options.out||path.join(__dirname,'output','comparison-'+Date.now()));
 if(!options.base||!options.candidate)throw Error('Use --base <commit> --candidate <commit>');
 if(options.mode==='gameplay'||options.mode==='all')options.mode='art';
 fs.mkdirSync(out,{recursive:true});
 const git=(...a)=>cp.execFileSync('git',['-C',repo,...a],{encoding:'utf8'}).trim();
 for(const side of ['base','candidate']){
  const ref=git('rev-parse','--verify',options[side]+'^{commit}'),tree=path.join(out,'worktree-'+side);
  git('worktree','add','--detach',tree,ref);
  try{const command=[path.join(__dirname,'run.cjs'),'--root',tree,'--mode',options.mode,'--out',path.join(out,side),'--profile',options.profile,'--max-frames',String(options.maxFrames)];if(options.reduced)command.push('--reduced');if(options.only)command.push('--only',options.only);if(options.shot)command.push('--shot',options.shot);cp.execFileSync(process.execPath,command,{stdio:'inherit',timeout:3600000});}
  finally{git('worktree','remove',tree);}
 }
 cp.execFileSync('python3',[path.join(__dirname,'compare.py'),path.join(out,'base'),path.join(out,'candidate'),'--out',out],{stdio:'inherit'});
}
main().catch(e=>{console.error(e);process.exitCode=1;});
