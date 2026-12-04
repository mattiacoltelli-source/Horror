// A hidden shortcut, not an authentication system. Existing shared URLs stay public.
import { personalVersions } from '../personal.js';

let active=null;
export function openProfileMenu(intro) {
  if(intro.classList.contains('hidden'))return;
  if(active){active.focus();return;}
  const previous=document.activeElement,dialog=document.createElement('dialog'),style=document.createElement('style');
  dialog.id='profile-menu';dialog.setAttribute('aria-labelledby','profile-menu-title');dialog.setAttribute('aria-modal','true');
  style.id='profile-menu-style';style.textContent=`
    #profile-menu{position:fixed;inset:0;margin:auto;width:min(360px,calc(100vw - 32px));max-height:80vh;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;padding:18px;background:#090d0b;color:#ccd0c9;border:1px solid #485247;border-radius:4px;box-shadow:0 12px 64px #000;font:14px "Courier New",monospace;text-align:left}
    #profile-menu::backdrop{background:rgba(0,0,0,.82)}
    #profile-menu .profile-head{position:sticky;top:-18px;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;padding-bottom:8px;background:#090d0b}
    #profile-menu h2{margin:0;font:inherit;letter-spacing:.08em}
    #profile-menu button{min-width:44px;min-height:44px;padding:8px;border:1px solid #485247;letter-spacing:0;font:inherit}
    #profile-menu nav{display:grid;gap:7px}
    #profile-menu a{display:flex;align-items:center;min-height:46px;padding:10px 14px;border:1px solid #354135;color:#d4d8cf;text-decoration:none;letter-spacing:.06em}
    #profile-menu a:focus-visible,#profile-menu button:focus-visible{outline:2px solid #b6c3a9;outline-offset:2px}
    #profile-menu a:active{background:#1b251c}
    #profile-menu-backdrop{position:fixed;inset:0;z-index:89;background:rgba(0,0,0,.82)}
    #profile-menu[open]{z-index:90}
  `;
  const heading=document.createElement('div'),title=document.createElement('h2'),close=document.createElement('button'),list=document.createElement('nav');
  heading.className='profile-head';title.id='profile-menu-title';title.textContent='Versioni personalizzate';
  close.type='button';close.textContent='×';close.setAttribute('aria-label','Chiudi versioni personalizzate');
  heading.append(title,close);list.setAttribute('aria-label','Scegli una versione');
  const diagnostic=new URLSearchParams(location.search).get('perf')==='1';
  for(const profile of personalVersions()){
    const link=document.createElement('a'),url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('per',profile.key);if(diagnostic)url.searchParams.set('perf','1');
    link.textContent=profile.name;link.href=url.href;link.dataset.profile=profile.key;list.append(link);
  }
  dialog.append(heading,list);let backdrop=null,closed=false;
  // Absorb the tail of the seven-tap gesture, even if it lands on a link or
  // the close/backdrop controls. Require a brief quiet gap, not just seven taps.
  // Event-driven only: no timers, frame work or listeners left in the game.
  const settleMs=650;let quietUntil=performance.now()+settleMs,blockedPointer=false;
  const pointerDown=()=>{const now=performance.now();blockedPointer=now<quietUntil;if(blockedPointer)quietUntil=now+settleMs;};
  const guardClick=event=>{
    const now=performance.now(),blocked=blockedPointer||event.detail!==0&&now<quietUntil;
    blockedPointer=false;
    if(!blocked)return;
    quietUntil=now+settleMs;event.preventDefault();event.stopImmediatePropagation();
  };
  const guard=element=>{
    element.addEventListener('pointerdown',pointerDown,true);
    element.addEventListener('pointercancel',()=>{blockedPointer=false;},true);
    element.addEventListener('click',guardClick,true);
  };
  guard(dialog);
  const cleanup=()=>{
    if(closed)return;closed=true;observer.disconnect();document.removeEventListener('keydown',key);dialog.remove();style.remove();backdrop?.remove();active=null;
    if(!intro.classList.contains('hidden')&&previous?.isConnected)previous.focus({preventScroll:true});
  };
  const dismiss=()=>{if(typeof dialog.close==='function'&&dialog.open)dialog.close();cleanup();};
  const key=event=>{
    blockedPointer=false; // deliberate keyboard activation remains immediate
    if(event.key==='Escape'){event.preventDefault();dismiss();}
    if(event.key==='Tab'){
      const links=list.querySelectorAll('a'),last=links[links.length-1];
      if(event.shiftKey&&document.activeElement===close){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();close.focus();}
    }
  };
  const observer=new MutationObserver(()=>{if(intro.classList.contains('hidden'))dismiss();});
  observer.observe(intro,{attributes:true,attributeFilter:['class']});
  close.addEventListener('click',dismiss);dialog.addEventListener('close',cleanup);
  dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismiss();});
  document.addEventListener('keydown',key);document.head.append(style);document.body.append(dialog);active=dialog;
  if(typeof dialog.showModal==='function')dialog.showModal();
  else{backdrop=document.createElement('div');backdrop.id='profile-menu-backdrop';guard(backdrop);backdrop.addEventListener('click',dismiss);document.body.append(backdrop);dialog.setAttribute('open','');dialog.setAttribute('role','dialog');}
  close.focus({preventScroll:true});
}
