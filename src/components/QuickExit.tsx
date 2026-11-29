/** A neutral page to land on. `location.replace` keeps Mona out of the Back history. */
export const QUICK_EXIT_URL = 'https://www.google.com/search?q=weather+today'

/**
 * Plain script, inlined in <head>, so quick exit works the moment the page
 * appears, before React has loaded. Handles the button and Escape pressed twice.
 * It blanks the screen first, so nothing is left showing while the neutral page loads.
 */
export const quickExitScript = `(function(){
  var url=${JSON.stringify(QUICK_EXIT_URL)};
  function go(){
    var h=document.documentElement;h.style.display='none';document.title='';
    try{document.body&&(document.body.innerHTML='')}catch(e){}
    try{sessionStorage.clear()}catch(e){}
    location.replace(url)
  }
  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest&&e.target.closest('[data-quick-exit]');
    if(t){e.preventDefault();go()}
  },true);
  var last=0;
  document.addEventListener('keydown',function(e){
    if(e.key!=='Escape')return;var now=Date.now();if(now-last<800)go();last=now;
  },true);
})();`

/**
 * Leaves the app instantly. Shown on every page. It does not wait for sign-out or
 * anything else on the network. Without scripts it is still an ordinary link.
 */
export function QuickExit() {
  return (
    <a
      href={QUICK_EXIT_URL}
      data-quick-exit=""
      rel="noreferrer"
      className="fixed top-[calc(10px+env(safe-area-inset-top))] right-3 z-[60] inline-flex min-h-11 items-center rounded-full border border-line bg-card px-4 text-sm font-semibold text-ink no-underline shadow-sm"
      title="Leave this site now (or press Esc twice)"
    >
      Quick exit
    </a>
  )
}
