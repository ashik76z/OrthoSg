// Faculty page controls; contains no faculty content or identity data.
(() => {
  const copy=document.querySelector("[data-copy]"),status=document.querySelector("[data-copy-status]");
  copy?.addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText(copy.dataset.copy);status.textContent="Learner link copied.";}
    catch{status.textContent="Copy the learner link manually.";}
  });
  document.querySelector("[data-print]")?.addEventListener("click",()=>window.print());
  let folds=[];
  addEventListener("beforeprint",()=>{folds=[...document.querySelectorAll("details:not([open])")];folds.forEach(d=>d.open=true);});
  addEventListener("afterprint",()=>{folds.forEach(d=>d.open=false);folds=[];});
})();
