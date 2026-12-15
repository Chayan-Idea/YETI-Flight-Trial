/* Flight Log Analyzer integration.
   The review dashboard is loaded only when the Flight Log Analyzer panel becomes visible.
   Its document, styles, scripts and DOM are isolated in a sandboxed same-origin iframe.
   This module does not read or mutate sibling-module state. */
(function(){
 'use strict';
 const panel=document.getElementById('flightLogAnalyzerPanel');
 const frame=document.getElementById('flightDataReviewFrame');
 const loading=document.getElementById('flightLogReviewLoading');
 if(!panel||!frame)return;
 let loaded=false;
 function loadReview(){
  if(loaded||panel.hidden)return;
  loaded=true;
  if(loading)loading.textContent='Loading local Flight Data Review libraries…';
  frame.src='./flight-data-review/index.html';
 }
 frame.addEventListener('load',()=>{
  if(loading)loading.hidden=true;
  frame.classList.add('is-ready');
 });
 frame.addEventListener('error',()=>{
  loaded=false;
  if(loading){loading.hidden=false;loading.textContent='Flight Data Review could not be loaded. Please refresh the application and try again.';}
 });
 const observer=new MutationObserver(loadReview);
 observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
 if(!panel.hidden)loadReview();
 window.YETIFlightLogAnalyzer=Object.freeze({panelId:'flightLogAnalyzerPanel',frameId:'flightDataReviewFrame',load:loadReview});
})();
