(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))t(e);new MutationObserver(e=>{for(let n of e)if(n.type===`childList`)for(let e of n.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&t(e)}).observe(document,{childList:!0,subtree:!0});function t(e){var t;if(e.ep)return;e.ep=!0;let n=(t={},e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t);fetch(e.href,n)}})();var e=globalThis,t=e.ShadowRoot&&(e.ShadyCSS===void 0||e.ShadyCSS.nativeShadow)&&`adoptedStyleSheets`in Document.prototype&&`replace`in CSSStyleSheet.prototype,n=Symbol(),r=new WeakMap,i=class{constructor(e,t,r){if(this._$cssResult$=!0,r!==n)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o,n=this.t;if(t&&e===void 0){let t=n!==void 0&&n.length===1;t&&(e=r.get(n)),e===void 0&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),t&&r.set(n,e))}return e}toString(){return this.cssText}},a=e=>new i(typeof e==`string`?e:e+``,void 0,n),o=(e,...t)=>new i(e.length===1?e[0]:t.reduce((t,n,r)=>t+(e=>{if(!0===e._$cssResult$)return e.cssText;if(typeof e==`number`)return e;throw Error(`Value passed to 'css' function must be a 'css' function result: `+e+`. Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.`)})(n)+e[r+1],e[0]),e,n),s=(n,r)=>{if(t)n.adoptedStyleSheets=r.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let t of r){let r=document.createElement(`style`),i=e.litNonce;i!==void 0&&r.setAttribute(`nonce`,i),r.textContent=t.cssText,n.appendChild(r)}},c=t?e=>e:e=>e instanceof CSSStyleSheet?(e=>{let t=``;for(let n of e.cssRules)t+=n.cssText;return a(t)})(e):e,{is:l,defineProperty:u,getOwnPropertyDescriptor:d,getOwnPropertyNames:f,getOwnPropertySymbols:ee,getPrototypeOf:p}=Object,m=globalThis,h=m.trustedTypes,te=h?h.emptyScript:``,g=m.reactiveElementPolyfillSupport,_=(e,t)=>e,ne={toAttribute(e,t){switch(t){case Boolean:e=e?te:null;break;case Object:case Array:e=e==null?e:JSON.stringify(e)}return e},fromAttribute(e,t){let n=e;switch(t){case Boolean:n=e!==null;break;case Number:n=e===null?null:Number(e);break;case Object:case Array:try{n=JSON.parse(e)}catch{n=null}}return n}},re=(e,t)=>!l(e,t),ie={attribute:!0,type:String,converter:ne,reflect:!1,useDefault:!1,hasChanged:re};Symbol.metadata??=Symbol(`metadata`),m.litPropertyMetadata??=new WeakMap;var v=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??=[]).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=ie){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){let n=Symbol(),r=this.getPropertyDescriptor(e,n,t);r!==void 0&&u(this.prototype,e,r)}}static getPropertyDescriptor(e,t,n){let{get:r,set:i}=d(this.prototype,e)??{get(){return this[t]},set(e){this[t]=e}};return{get:r,set(t){let a=r?.call(this);i?.call(this,t),this.requestUpdate(e,a,n)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??ie}static _$Ei(){if(this.hasOwnProperty(_(`elementProperties`)))return;let e=p(this);e.finalize(),e.l!==void 0&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(_(`finalized`)))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(_(`properties`))){let e=this.properties,t=[...f(e),...ee(e)];for(let n of t)this.createProperty(n,e[n])}let e=this[Symbol.metadata];if(e!==null){let t=litPropertyMetadata.get(e);if(t!==void 0)for(let[e,n]of t)this.elementProperties.set(e,n)}this._$Eh=new Map;for(let[e,t]of this.elementProperties){let n=this._$Eu(e,t);n!==void 0&&this._$Eh.set(n,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){let t=[];if(Array.isArray(e)){let n=new Set(e.flat(1/0).reverse());for(let e of n)t.unshift(c(e))}else e!==void 0&&t.push(c(e));return t}static _$Eu(e,t){let n=t.attribute;return!1===n?void 0:typeof n==`string`?n:typeof e==`string`?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(e=>this.enableUpdating=e),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(e=>e(this))}addController(e){(this._$EO??=new Set).add(e),this.renderRoot!==void 0&&this.isConnected&&e.hostConnected?.()}removeController(e){this._$EO?.delete(e)}_$E_(){let e=new Map,t=this.constructor.elementProperties;for(let n of t.keys())this.hasOwnProperty(n)&&(e.set(n,this[n]),delete this[n]);e.size>0&&(this._$Ep=e)}createRenderRoot(){let e=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return s(e,this.constructor.elementStyles),e}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(e=>e.hostConnected?.())}enableUpdating(e){}disconnectedCallback(){this._$EO?.forEach(e=>e.hostDisconnected?.())}attributeChangedCallback(e,t,n){this._$AK(e,n)}_$ET(e,t){let n=this.constructor.elementProperties.get(e),r=this.constructor._$Eu(e,n);if(r!==void 0&&!0===n.reflect){let i=(n.converter?.toAttribute===void 0?ne:n.converter).toAttribute(t,n.type);this._$Em=e,i==null?this.removeAttribute(r):this.setAttribute(r,i),this._$Em=null}}_$AK(e,t){let n=this.constructor,r=n._$Eh.get(e);if(r!==void 0&&this._$Em!==r){let e=n.getPropertyOptions(r),i=typeof e.converter==`function`?{fromAttribute:e.converter}:e.converter?.fromAttribute===void 0?ne:e.converter;this._$Em=r;let a=i.fromAttribute(t,e.type);this[r]=a??this._$Ej?.get(r)??a,this._$Em=null}}requestUpdate(e,t,n,r=!1,i){if(e!==void 0){let a=this.constructor;if(!1===r&&(i=this[e]),n??=a.getPropertyOptions(e),!((n.hasChanged??re)(i,t)||n.useDefault&&n.reflect&&i===this._$Ej?.get(e)&&!this.hasAttribute(a._$Eu(e,n))))return;this.C(e,t,n)}!1===this.isUpdatePending&&(this._$ES=this._$EP())}C(e,t,{useDefault:n,reflect:r,wrapped:i},a){n&&!(this._$Ej??=new Map).has(e)&&(this._$Ej.set(e,a??t??this[e]),!0!==i||a!==void 0)||(this._$AL.has(e)||(this.hasUpdated||n||(t=void 0),this._$AL.set(e,t)),!0===r&&this._$Em!==e&&(this._$Eq??=new Set).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let e=this.scheduleUpdate();return e!=null&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[e,t]of this._$Ep)this[e]=t;this._$Ep=void 0}let e=this.constructor.elementProperties;if(e.size>0)for(let[t,n]of e){let{wrapped:e}=n,r=this[t];!0!==e||this._$AL.has(t)||r===void 0||this.C(t,void 0,n,r)}}let e=!1,t=this._$AL;try{(e=this.shouldUpdate(t))?(this.willUpdate(t),this._$EO?.forEach(e=>e.hostUpdate?.()),this.update(t)):this._$EM()}catch(t){throw e=!1,this._$EM(),t}e&&this._$AE(t)}willUpdate(e){}_$AE(e){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(e){}firstUpdated(e){}};v.elementStyles=[],v.shadowRootOptions={mode:`open`},v[_(`elementProperties`)]=new Map,v[_(`finalized`)]=new Map,g?.({ReactiveElement:v}),(m.reactiveElementVersions??=[]).push(`2.1.2`);var y=globalThis,ae=e=>e,b=y.trustedTypes,oe=b?b.createPolicy(`lit-html`,{createHTML:e=>e}):void 0,se=`$lit$`,x=`lit$${Math.random().toFixed(9).slice(2)}$`,ce=`?`+x,le=`<${ce}>`,S=document,C=()=>S.createComment(``),w=e=>e===null||typeof e!=`object`&&typeof e!=`function`,T=Array.isArray,ue=e=>T(e)||typeof e?.[Symbol.iterator]==`function`,E=`[ 	
\f\r]`,D=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,de=/-->/g,et=/>/g,O=RegExp(`>|${E}(?:([^\\s"'>=/]+)(${E}*=${E}*(?:[^ 	
\r"'\`<>=]|("|')|))|$)`,`g`),tt=/'/g,nt=/"/g,rt=/^(?:script|style|textarea|title)$/i,it=e=>(t,...n)=>({_$litType$:e,strings:t,values:n}),k=it(1),at=it(2),A=Symbol.for(`lit-noChange`),j=Symbol.for(`lit-nothing`),ot=new WeakMap,M=S.createTreeWalker(S,129);function st(e,t){if(!T(e)||!e.hasOwnProperty(`raw`))throw Error(`invalid template strings array`);return oe===void 0?t:oe.createHTML(t)}var ct=(e,t)=>{let n=e.length-1,r=[],i,a=t===2?`<svg>`:t===3?`<math>`:``,o=D;for(let t=0;t<n;t++){let n=e[t],s,c,l=-1,u=0;for(;u<n.length&&(o.lastIndex=u,(c=o.exec(n))!==null);)u=o.lastIndex,o===D?c[1]===`!--`?o=de:c[1]===void 0?c[2]===void 0?c[3]!==void 0&&(o=O):(rt.test(c[2])&&(i=RegExp(`</`+c[2],`g`)),o=O):o=et:o===O?c[0]===`>`?(o=i??D,l=-1):c[1]===void 0?l=-2:(l=o.lastIndex-c[2].length,s=c[1],o=c[3]===void 0?O:c[3]===`"`?nt:tt):o===nt||o===tt?o=O:o===de||o===et?o=D:(o=O,i=void 0);let d=o===O&&e[t+1].startsWith(`/>`)?` `:``;a+=o===D?n+le:l>=0?(r.push(s),n.slice(0,l)+se+n.slice(l)+x+d):n+x+(l===-2?t:d)}return[st(e,a+(e[n]||`<?>`)+(t===2?`</svg>`:t===3?`</math>`:``)),r]},N=class e{constructor({strings:t,_$litType$:n},r){let i;this.parts=[];let a=0,o=0,s=t.length-1,c=this.parts,[l,u]=ct(t,n);if(this.el=e.createElement(l,r),M.currentNode=this.el.content,n===2||n===3){let e=this.el.content.firstChild;e.replaceWith(...e.childNodes)}for(;(i=M.nextNode())!==null&&c.length<s;){if(i.nodeType===1){if(i.hasAttributes())for(let e of i.getAttributeNames())if(e.endsWith(se)){let t=u[o++],n=i.getAttribute(e).split(x),r=/([.?@])?(.*)/.exec(t);c.push({type:1,index:a,name:r[2],strings:n,ctor:r[1]===`.`?ut:r[1]===`?`?dt:r[1]===`@`?en:I}),i.removeAttribute(e)}else e.startsWith(x)&&(c.push({type:6,index:a}),i.removeAttribute(e));if(rt.test(i.tagName)){let e=i.textContent.split(x),t=e.length-1;if(t>0){i.textContent=b?b.emptyScript:``;for(let n=0;n<t;n++)i.append(e[n],C()),M.nextNode(),c.push({type:2,index:++a});i.append(e[t],C())}}}else if(i.nodeType===8){if(i.data===ce)c.push({type:2,index:a});else{let e=-1;for(;(e=i.data.indexOf(x,e+1))!==-1;)c.push({type:7,index:a}),e+=x.length-1}}a++}}static createElement(e,t){let n=S.createElement(`template`);return n.innerHTML=e,n}};function P(e,t,n=e,r){if(t===A)return t;let i=r===void 0?n._$Cl:n._$Co?.[r],a=w(t)?void 0:t._$litDirective$;return i?.constructor!==a&&(i?._$AO?.(!1),a===void 0?i=void 0:(i=new a(e))._$AT(e,n,r),r===void 0?n._$Cl=i:(n._$Co??=[])[r]=i),i!==void 0&&(t=P(e,i._$AS(e,t.values),i,r)),t}var lt=class{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){let{el:{content:t},parts:n}=this._$AD,r=(e?.creationScope??S).importNode(t,!0);M.currentNode=r;let i=M.nextNode(),a=0,o=0,s=n[0];for(;s!==void 0;){if(a===s.index){let t;s.type===2?t=new F(i,i.nextSibling,this,e):s.type===1?t=new s.ctor(i,s.name,s.strings,this,e):s.type===6&&(t=new tn(i,this,e)),this._$AV.push(t),s=n[++o]}a!==s?.index&&(i=M.nextNode(),a++)}return M.currentNode=S,r}p(e){let t=0;for(let n of this._$AV)n!==void 0&&(n.strings===void 0?n._$AI(e[t]):(n._$AI(e,n,t),t+=n.strings.length-2)),t++}},F=class e{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(e,t,n,r){this.type=2,this._$AH=j,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=n,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let e=this._$AA.parentNode,t=this._$AM;return t!==void 0&&e?.nodeType===11&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=P(this,e,t),w(e)?e===j||e==null||e===``?(this._$AH!==j&&this._$AR(),this._$AH=j):e!==this._$AH&&e!==A&&this._(e):e._$litType$===void 0?e.nodeType===void 0?ue(e)?this.k(e):this._(e):this.T(e):this.$(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==j&&w(this._$AH)?this._$AA.nextSibling.data=e:this.T(S.createTextNode(e)),this._$AH=e}$(e){let{values:t,_$litType$:n}=e,r=typeof n==`number`?this._$AC(e):(n.el===void 0&&(n.el=N.createElement(st(n.h,n.h[0]),this.options)),n);if(this._$AH?._$AD===r)this._$AH.p(t);else{let e=new lt(r,this),n=e.u(this.options);e.p(t),this.T(n),this._$AH=e}}_$AC(e){let t=ot.get(e.strings);return t===void 0&&ot.set(e.strings,t=new N(e)),t}k(t){T(this._$AH)||(this._$AH=[],this._$AR());let n=this._$AH,r,i=0;for(let a of t)i===n.length?n.push(r=new e(this.O(C()),this.O(C()),this,this.options)):r=n[i],r._$AI(a),i++;i<n.length&&(this._$AR(r&&r._$AB.nextSibling,i),n.length=i)}_$AR(e=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);e!==this._$AB;){let t=ae(e).nextSibling;ae(e).remove(),e=t}}setConnected(e){this._$AM===void 0&&(this._$Cv=e,this._$AP?.(e))}},I=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,n,r,i){this.type=1,this._$AH=j,this._$AN=void 0,this.element=e,this.name=t,this._$AM=r,this.options=i,n.length>2||n[0]!==``||n[1]!==``?(this._$AH=Array(n.length-1).fill(new String),this.strings=n):this._$AH=j}_$AI(e,t=this,n,r){let i=this.strings,a=!1;if(i===void 0)e=P(this,e,t,0),(a=!w(e)||e!==this._$AH&&e!==A)&&(this._$AH=e);else{let r=e,o,s;for(e=i[0],o=0;o<i.length-1;o++)(s=P(this,r[n+o],t,o))===A&&(s=this._$AH[o]),a||=!w(s)||s!==this._$AH[o],s===j?e=j:e!==j&&(e+=(s??``)+i[o+1]),this._$AH[o]=s}a&&!r&&this.j(e)}j(e){e===j?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??``)}},ut=class extends I{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===j?void 0:e}},dt=class extends I{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==j)}},en=class extends I{constructor(e,t,n,r,i){super(e,t,n,r,i),this.type=5}_$AI(e,t=this){if((e=P(this,e,t,0)??j)===A)return;let n=this._$AH,r=e===j&&n!==j||e.capture!==n.capture||e.once!==n.once||e.passive!==n.passive,i=e!==j&&(n===j||r);r&&this.element.removeEventListener(this.name,this,n),i&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){typeof this._$AH==`function`?this._$AH.call(this.options?.host??this.element,e):this._$AH.handleEvent(e)}},tn=class{constructor(e,t,n){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=n}get _$AU(){return this._$AM._$AU}_$AI(e){P(this,e)}};(0,y.litHtmlPolyfillSupport)?.(N,F),(y.litHtmlVersions??=[]).push(`3.3.3`);var nn=(e,t,n)=>{let r=n?.renderBefore??t,i=r._$litPart$;if(i===void 0){let e=n?.renderBefore??null;r._$litPart$=i=new F(t.insertBefore(C(),e),e,void 0,n??{})}return i._$AI(e),i},L=globalThis,R=class extends v{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let e=super.createRenderRoot();return this.renderOptions.renderBefore??=e.firstChild,e}update(e){let t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=nn(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return A}};R._$litElement$=!0,R.finalized=!0,L.litElementHydrateSupport?.({LitElement:R}),(0,L.litElementPolyfillSupport)?.({LitElement:R}),(L.litElementVersions??=[]).push(`4.2.2`);var z;{let e=z||={};e.Unimplemented=`UNIMPLEMENTED`,e.Unavailable=`UNAVAILABLE`}var B=class extends Error{constructor(e,t,n){super(e),this.message=e,this.code=t,this.data=n}},rn=e=>e?.androidBridge?`android`:e?.webkit?.messageHandlers?.bridge?`ios`:`web`,an=e=>{let t=e.CapacitorCustomPlatform||null,n=e.Capacitor||{},r=n.Plugins=n.Plugins||{},i=()=>t===null?rn(e):t.name,a=()=>i()!==`web`,o=e=>!!(l.get(e)?.platforms.has(i())||s(e)),s=e=>n.PluginHeaders?.find(t=>t.name===e),c=t=>e.console.error(t),l=new Map;return n.convertFileSrc||=e=>e,n.getPlatform=i,n.handleError=c,n.isNativePlatform=a,n.isPluginAvailable=o,n.registerPlugin=(e,a={})=>{let o=l.get(e);if(o)return console.warn(`Capacitor plugin "${e}" already registered. Cannot register plugins twice.`),o.proxy;let c=i(),u=s(e),d,f=async()=>(!d&&c in a?d=d=typeof a[c]==`function`?await a[c]():a[c]:t!==null&&!d&&`web`in a&&(d=d=typeof a.web==`function`?await a.web():a.web),d),ee=(t,r)=>{if(u){let i=u?.methods.find(e=>r===e.name);if(i)return i.rtype===`promise`?t=>n.nativePromise(e,r.toString(),t):(t,i)=>n.nativeCallback(e,r.toString(),t,i);if(t)return t[r]?.bind(t)}else if(t)return t[r]?.bind(t);else throw new B(`"${e}" plugin is not implemented on ${c}`,z.Unimplemented)},p=t=>{let n,r=(...r)=>{let i=f().then(i=>{let a=ee(i,t);if(a){let e=a(...r);return n=e?.remove,e}throw new B(`"${e}.${t}()" is not implemented on ${c}`,z.Unimplemented)});return t===`addListener`&&(i.remove=async()=>n()),i};return r.toString=()=>`${t.toString()}() { [capacitor code] }`,Object.defineProperty(r,"name",{value:t,writable:!1,configurable:!1}),r},m=p(`addListener`),h=p(`removeListener`),te=(e,t)=>{let n=m({eventName:e},t).then(e=>e),r=async()=>{let t=await n;await h({eventName:e,callbackId:t})},i=new Promise(e=>n.then(()=>e({remove:r})));return i.remove=async()=>{console.warn(`Using addListener() without 'await' is deprecated.`),await r()},i},g=new Proxy({},{get(e,t){switch(t){case`$$typeof`:return;case`toJSON`:return()=>({});case`addListener`:return u?te:m;case`removeListener`:return h;default:return p(t)}}});return r[e]=g,l.set(e,{name:e,proxy:g,platforms:new Set([...Object.keys(a),...u?[c]:[]])}),g},n.Exception=B,n.DEBUG=!!n.DEBUG,n.isLoggingEnabled=!!n.isLoggingEnabled,n},V=(e=>e.Capacitor=an(e))(typeof globalThis<`u`?globalThis:typeof self<`u`?self:typeof window<`u`?window:typeof global<`u`?global:{}),H=V.registerPlugin,U=class{constructor(){this.listeners={},this.retainedEventArguments={},this.windowListeners={}}addListener(e,t){let n=!1;this.listeners[e]||(this.listeners[e]=[],n=!0),this.listeners[e].push(t);let r=this.windowListeners[e];return r&&!r.registered&&this.addWindowListener(r),n&&this.sendRetainedArgumentsForEvent(e),Promise.resolve({remove:async()=>this.removeListener(e,t)})}async removeAllListeners(){this.listeners={};for(let e in this.windowListeners)this.removeWindowListener(this.windowListeners[e]);this.windowListeners={}}notifyListeners(e,t,n){let r=this.listeners[e];if(r)r.forEach(e=>e(t));else if(n){let n=this.retainedEventArguments[e];(n||=[]).push(t),this.retainedEventArguments[e]=n}}hasListeners(e){return!!this.listeners[e]?.length}registerWindowListener(e,t){this.windowListeners[t]={registered:!1,windowEventName:e,pluginEventName:t,handler:e=>{this.notifyListeners(t,e)}}}unimplemented(e=`not implemented`){return new V.Exception(e,z.Unimplemented)}unavailable(e=`not available`){return new V.Exception(e,z.Unavailable)}async removeListener(e,t){let n=this.listeners[e];if(!n)return;let r=n.indexOf(t);r!==-1&&this.listeners[e].splice(r,1),this.listeners[e].length||this.removeWindowListener(this.windowListeners[e])}addWindowListener(e){window.addEventListener(e.windowEventName,e.handler),e.registered=!0}removeWindowListener(e){e&&(window.removeEventListener(e.windowEventName,e.handler),e.registered=!1)}sendRetainedArgumentsForEvent(e){let t=this.retainedEventArguments[e];t&&(delete this.retainedEventArguments[e],t.forEach(t=>{this.notifyListeners(e,t)}))}},on=e=>encodeURIComponent(e).replace(/%(2[346B]|5E|60|7C)/g,decodeURIComponent).replace(/[()]/g,escape),sn=e=>e.replace(/(%[\dA-F]{2})+/gi,decodeURIComponent),cn=class extends U{async getCookies(){let e=document.cookie,t={};return e.split(`;`).forEach(e=>{if(e.length<=0)return;let[n,r]=e.replace(/=/,`CAP_COOKIE`).split(`CAP_COOKIE`);n=sn(n).trim(),r=sn(r).trim(),t[n]=r}),t}async setCookie(e){try{let t=on(e.key),n=on(e.value),r=e.expires?`; expires=${e.expires.replace(`expires=`,``)}`:``,i=(e.path||`/`).replace(`path=`,``),a=e.url!=null&&e.url.length>0?`domain=${e.url}`:``;document.cookie=`${t}=${n||``}${r}; path=${i}; ${a};`}catch(e){return Promise.reject(e)}}async deleteCookie(e){try{document.cookie=`${e.key}=; Max-Age=0`}catch(e){return Promise.reject(e)}}async clearCookies(){try{let e=document.cookie.split(`;`)||[];for(let t of e)document.cookie=t.replace(/^ +/,``).replace(/=.*/,`=;expires=${new Date().toUTCString()};path=/`)}catch(e){return Promise.reject(e)}}async clearAllCookies(){try{await this.clearCookies()}catch(e){return Promise.reject(e)}}};H(`CapacitorCookies`,{web:()=>new cn});var ln=async e=>new Promise((t,n)=>{let r=new FileReader;r.onload=()=>{let e=r.result;t(e.indexOf(`,`)>=0?e.split(`,`)[1]:e)},r.onerror=e=>n(e),r.readAsDataURL(e)}),un=(e={})=>{let t=Object.keys(e);return Object.keys(e).map(e=>e.toLocaleLowerCase()).reduce((n,r,i)=>(n[r]=e[t[i]],n),{})},dn=(e,t=!0)=>e?Object.entries(e).reduce((e,n)=>{let[r,i]=n,a,o;return Array.isArray(i)?(o=``,i.forEach(e=>{a=t?encodeURIComponent(e):e,o+=`${r}=${a}&`}),o.slice(0,-1)):(a=t?encodeURIComponent(i):i,o=`${r}=${a}`),`${e}&${o}`},``).substr(1):null,er=(e,t={})=>{let n=Object.assign({method:e.method||`GET`,headers:e.headers},t),r=un(e.headers)[`content-type`]||``;if(typeof e.data==`string`)n.body=e.data;else if(r.includes(`application/x-www-form-urlencoded`)){let t=new URLSearchParams;for(let[n,r]of Object.entries(e.data||{}))t.set(n,r);n.body=t.toString()}else if(r.includes(`multipart/form-data`)||e.data instanceof FormData){let t=new FormData;if(e.data instanceof FormData)e.data.forEach((e,n)=>{t.append(n,e)});else for(let n of Object.keys(e.data))t.append(n,e.data[n]);n.body=t;let r=new Headers(n.headers);r.delete(`content-type`),n.headers=r}else(r.includes(`application/json`)||typeof e.data==`object`)&&(n.body=JSON.stringify(e.data));return n},tr=class extends U{async request(e){let t=er(e,e.webFetchExtra),n=dn(e.params,e.shouldEncodeUrlParams),r=n?`${e.url}?${n}`:e.url,i=await fetch(r,t),a=i.headers.get(`content-type`)||``,{responseType:o=`text`}=i.ok?e:{},s,c;switch(a.includes(`application/json`)&&(o=`json`),o){case`arraybuffer`:case`blob`:c=await i.blob(),s=await ln(c);break;case`json`:s=await i.json();break;default:s=await i.text()}let l={};return i.headers.forEach((e,t)=>{l[t]=e}),{data:s,headers:l,status:i.status,url:i.url}}async get(e){return this.request(Object.assign(Object.assign({},e),{method:`GET`}))}async post(e){return this.request(Object.assign(Object.assign({},e),{method:`POST`}))}async put(e){return this.request(Object.assign(Object.assign({},e),{method:`PUT`}))}async patch(e){return this.request(Object.assign(Object.assign({},e),{method:`PATCH`}))}async delete(e){return this.request(Object.assign(Object.assign({},e),{method:`DELETE`}))}};H(`CapacitorHttp`,{web:()=>new tr});var nr;{let e=nr||={};e.Dark=`DARK`,e.Light=`LIGHT`,e.Default=`DEFAULT`}var rr;{let e=rr||={};e.StatusBar=`StatusBar`,e.NavigationBar=`NavigationBar`}var ir=class extends U{async setStyle(){this.unavailable(`not available for web`)}async setAnimation(){this.unavailable(`not available for web`)}async show(){this.unavailable(`not available for web`)}async hide(){this.unavailable(`not available for web`)}};H(`SystemBars`,{web:()=>new ir});function ar(e){let t=[],n={};for(let r of e){let e=r.indexOf(`=`);e>0?n[r.slice(0,e)]=r.slice(e+1):t.push(r)}return{args:t,kv:n}}function or(e){let t=e.replace(/\r/g,``).trim(),n=t.split(/\s+/),r=n[0]??``;return/^\+\d+$/.test(r)&&n.length>=2?{kind:`ok`,id:Number(r.slice(1)),verb:n[1],...ar(n.slice(2))}:/^-\d+$/.test(r)&&n.length>=2&&/^\d+$/.test(n[1])?{kind:`err`,id:Number(r.slice(1)),code:Number(n[1]),name:n[2]??``,args:n.slice(3)}:/^![A-Z]+$/.test(r)?{kind:`event`,name:r.slice(1),...ar(n.slice(1))}:{kind:`legacy`,text:t}}function sr(e,t,n=[]){return[`#`+e,t,...n].join(` `)+`
`}var cr={ç:`c`,ğ:`g`,ı:`i`,İ:`i`,ö:`o`,ş:`s`,ü:`u`,Ç:`c`,Ğ:`g`,I:`i`,Ö:`o`,Ş:`s`,Ü:`u`};function lr(e){return e.replace(/[çğıİöşüÇĞIÖŞÜ]/g,e=>cr[e]??e).toLowerCase().normalize(`NFD`).replace(/[\u0300-\u036f]/g,``).replace(/\s+/g,` `).trim()}var ur=[`isigi ac`,`ac`,`isigi yak`,`yak`,`aydinlan`],dr=[`isigi kapat`,`kapat`,`sondur`],ei=[`kapiyi ac`,`acil susam acil`,`yusuf hoca geldi`];function ti(e){let t=lr(e);return ur.includes(t)?{verb:`LIGHT`,args:[`1`]}:dr.includes(t)?{verb:`LIGHT`,args:[`0`]}:ei.includes(t)?{verb:`LEGACY_DOOR`,args:[]}:null}var ni=class{constructor(e=120){this.max=e,this.buf=``,this.overflow=!1}push(e){let t=[];for(let n of e)if(n===`
`){let e=this.buf.replace(/\r/g,``).trim();!this.overflow&&e&&t.push(e),this.buf=``,this.overflow=!1}else this.overflow||(this.buf+=n,this.buf.length>this.max&&(this.overflow=!0,this.buf=``));return t}},W=class extends Error{constructor(e,t,n=[]){super(`${e} ${t}`),this.code=e,this.name=t,this.args=n}};function ri(e){let t=e.trim().toLowerCase();if(t.length%2!=0||!/^[0-9a-f]*$/.test(t))throw Error(`Geçersiz hex`);let n=new Uint8Array(t.length/2);for(let e=0;e<n.length;e++)n[e]=parseInt(t.slice(e*2,e*2+2),16);return n}function G(e){return Array.from(e,e=>e.toString(16).padStart(2,`0`)).join(``)}async function ii(e,t){let n=await crypto.subtle.importKey(`raw`,e,{name:`HMAC`,hash:`SHA-256`},!1,[`sign`]),r=await crypto.subtle.sign(`HMAC`,n,new TextEncoder().encode(t));return G(new Uint8Array(r))}async function ai(e,t,n){return(await ii(e,`${t}|${n}`)).slice(0,16)}function oi(){return G(crypto.getRandomValues(new Uint8Array(16)))}var si={bt:`app`,clap:`clap`,keypad:`keypad`},ci=class{constructor(e,t={}){this.transport=e,this.state={connected:!1,connecting:!1,legacy:!1,version:null,light:!1,door:!1,dnd:!1,quiz:{a:6,b:1},lockedUntil:0,lastSeen:0,rttMs:null},this.log=[],this.id=0,this.pending=new Map,this.listeners={},this.key=null,this.buf=new ni,this.hb=null,this.reconnectTimer=null,this.reconnectDelay=2e3,this.manualClose=!1,this.o={timeoutMs:2500,heartbeatMs:0,autoReconnect:!1,maxLog:500,...t},e.onData(e=>this.buf.push(e).forEach(e=>this.onLine(e))),e.onClose(()=>this.onClosed())}on(e,t){let n=this.listeners[e]??=[];return n.push(t),()=>n.splice(n.indexOf(t),1)}fire(e,t){this.listeners[e]?.forEach(e=>e(t))}patch(e){this.state={...this.state,...e},this.fire(`state`,this.state)}addLog(e){let t={t:Date.now(),...e};this.log.push(t),this.log.length>this.o.maxLog&&this.log.shift(),this.fire(`log`,t)}setKey(e){this.key=e}get hasKey(){return!!this.key}async connect(){this.manualClose=!1,this.patch({connecting:!0});try{await this.transport.connect(),this.patch({connected:!0});try{let e=await this.request(`HELLO`);e.kind===`ok`&&this.applyStatus(e.kv),this.patch({legacy:!1,version:e.kind===`ok`?e.kv.v??null:null})}catch{this.patch({legacy:!0,version:`1.0`})}this.reconnectDelay=2e3,this.addLog({type:`conn`,detail:`${this.transport.label} bağlandı`}),this.startHeartbeat()}catch(e){throw this.patch({connected:!1}),e}finally{this.patch({connecting:!1})}}async disconnect(){this.manualClose=!0,this.stopHeartbeat(),this.reconnectTimer&&clearTimeout(this.reconnectTimer),await this.transport.disconnect(),this.onClosed()}onClosed(){this.stopHeartbeat();for(let[,e]of this.pending)clearTimeout(e.timer),e.reject(new W(0,`DISCONNECTED`));this.pending.clear(),this.state.connected&&this.addLog({type:`conn`,detail:`Bağlantı koptu`}),this.patch({connected:!1}),this.o.autoReconnect&&!this.manualClose&&(this.reconnectTimer=setTimeout(()=>{this.connect().catch(()=>this.onClosed())},this.reconnectDelay),this.reconnectDelay=Math.min(this.reconnectDelay*2,3e4))}startHeartbeat(){this.stopHeartbeat(),this.o.heartbeatMs&&!this.state.legacy&&(this.hb=setInterval(async()=>{let e=Date.now();try{await this.request(`PING`),this.patch({rttMs:Date.now()-e})}catch{this.patch({rttMs:null})}},this.o.heartbeatMs))}stopHeartbeat(){this.hb&&clearInterval(this.hb),this.hb=null}async sendRaw(e){this.fire(`raw`,{dir:`out`,line:e.trim()}),await this.transport.write(e.endsWith(`
`)?e:e+`
`)}request(e,t=[]){if(!this.state.connected)return Promise.reject(new W(0,`DISCONNECTED`));let n=this.id=this.id%9999+1;return new Promise((r,i)=>{let a=setTimeout(()=>{this.pending.delete(n),i(new W(0,`TIMEOUT`))},this.o.timeoutMs);this.pending.set(n,{resolve:r,reject:i,timer:a}),this.sendRaw(sr(n,e,t)).catch(e=>{clearTimeout(a),this.pending.delete(n),i(new W(0,String(e?.message??e)))})})}onLine(e){this.fire(`raw`,{dir:`in`,line:e}),this.state.lastSeen=Date.now();let t=or(e);if(t.kind===`ok`||t.kind===`err`){let e=this.pending.get(t.id);if(!e)return;clearTimeout(e.timer),this.pending.delete(t.id),t.kind===`ok`?e.resolve(t):(t.code===429&&this.patch({lockedUntil:Date.now()+Number(t.args[0]??30)*1e3}),e.reject(new W(t.code,t.name,t.args)))}else{if(t.kind===`event`)return this.onEvent(t.name,t.args,t.kv);t.text===`kapi acik`&&this.addLog({type:`door`,on:!0,source:`app`})}}onEvent(e,t,n){let r=t[0]===`1`,i=si[n.src]??`unknown`;switch(e){case`LIGHT`:this.patch({light:r}),this.addLog({type:`light`,on:r,source:i});break;case`DOOR`:this.patch({door:r}),r&&this.addLog({type:`door`,on:r,source:i});break;case`DND`:this.patch({dnd:r}),this.addLog({type:`dnd`,on:r,source:i});break;case`QUIZ`:t[0]!==`ask`&&this.addLog({type:`quiz`,result:t[0],source:`keypad`});break;case`LOCK`:this.patch({lockedUntil:Date.now()+Number(t[0])*1e3}),this.addLog({type:`lock`,detail:`${t[0]} sn kilit`});break;case`BOOT`:this.state.connected&&this.request(`STATUS`).then(e=>e.kind===`ok`&&this.applyStatus(e.kv)).catch(()=>{})}this.fire(`event`,{name:e,args:t,kv:n})}applyStatus(e){let t=Number(e.lock??0);this.patch({light:e.light===`1`,door:e.door===`1`,dnd:e.dnd===`1`,quiz:{a:Number(e.a??6),b:Number(e.b??1)},lockedUntil:t>0?Date.now()+t*1e3:0})}async setLight(e){if(this.state.legacy){let t=e===`toggle`?!this.state.light:e;await this.sendRaw(t?`ışığı aç`:`ışığı kapat`),this.patch({light:t});return}let t=await this.request(`LIGHT`,[e===`toggle`?`T`:e?`1`:`0`]);t.kind===`ok`&&this.patch({light:t.args[0]===`1`})}async setDnd(e){let t=await this.request(`DND`,[e?`1`:`0`]);t.kind===`ok`&&this.patch({dnd:t.args[0]===`1`})}async requestNonce(){let e=await this.request(`NONCE`);if(e.kind!==`ok`||!e.args[0])throw new W(400,`BAD`);return e.args[0]}async sendSigned(e,t){if(!this.key)throw new W(401,`NOKEY`);let n=await ai(this.key,e,t);return this.request(`SIG`,[n,...t.split(` `)])}async openDoor(){if(this.state.legacy)throw new W(426,`UPGRADE`);let e=await this.requestNonce();await this.sendSigned(e,`DOOR`)}async welcome(){if(this.state.legacy)throw new W(426,`UPGRADE`);let e=await this.requestNonce();await this.sendSigned(e,`WELCOME`)}async setQuiz(e,t){let n=await this.requestNonce(),r=await this.sendSigned(n,`QUIZ ${e} ${t}`);r.kind===`ok`&&this.patch({quiz:{a:Number(r.kv.a),b:Number(r.kv.b)}})}},K={nonceTtlMs:1e4,doorOpenMs:1500,quizRange:99},li=class{constructor(e){this.o=e,this.kind=`sim`,this.label=`Simülatör (demo)`,this.light=!1,this.dnd=!1,this.door=!1,this.quiz={a:6,b:1},this.doorOpenCount=0,this.blackhole=!1,this.dataCb=()=>{},this.closeCb=()=>{},this.buf=new ni,this.queue=Promise.resolve(),this.nonce=null,this.fails=0,this.lockedUntil=0,this.connected=!1}async connect(){this.connected=!0,this.emit(`!BOOT v=1.1`)}async disconnect(){this.connected=!1}onData(e){this.dataCb=e}onClose(e){this.closeCb=e}async write(e){if(this.connected&&!this.blackhole)for(let t of this.buf.push(e))this.queue=this.queue.then(()=>this.handle(t)).catch(()=>{})}writeLine(e){return this.write(e+`
`)}drop(){this.connected=!1,this.closeCb()}simulateClap(e){this.dnd||(this.emit(`!CLAP n=${e}`),e===2&&this.setLight(!this.light,`clap`))}simulateKeypad(e,t){if(this.emit(`!QUIZ ask x=${e}`),t===null)return this.emit(`!QUIZ timeout`);t===this.quiz.a*e+this.quiz.b?(this.emit(`!QUIZ ok`),this.openDoor(`keypad`)):this.emit(`!QUIZ fail`)}emit(e){if(!this.connected)return;let t=this.o.latencyMs??20;setTimeout(()=>this.dataCb(e+`
`),t)}setLight(e,t){this.light=e,this.emit(`!LIGHT ${+!!e} src=${t}`)}openDoor(e){return!this.door&&(this.door=!0,this.doorOpenCount++,this.emit(`!DOOR 1 src=${e}`),setTimeout(()=>{this.door=!1,this.emit(`!DOOR 0`)},this.o.doorOpenMs??K.doorOpenMs),!0)}lockRemaining(){return Math.max(0,Math.ceil((this.lockedUntil-Date.now())/1e3))}status(){return`light=${+!!this.light} door=${+!!this.door} dnd=${+!!this.dnd} a=${this.quiz.a} b=${this.quiz.b} lock=${this.lockRemaining()}`}async handle(e){if(!e.startsWith(`#`)){let t=ti(e);t?.verb===`LIGHT`?this.setLight(t.args[0]===`1`,`bt`):t?.verb===`LEGACY_DOOR`&&this.emit(`kapi komutu kapali`);return}let[t,n=``,...r]=e.split(/\s+/),i=t.slice(1),a=e=>this.emit(`+${i} ${e}`),o=(e,t,n=``)=>this.emit(`-${i} ${e} ${t}${n?` `+n:``}`);switch(n){case`HELLO`:return a(`HELLO v=1.1 ${this.status()}`);case`PING`:return a(`PONG`);case`STATUS`:return a(`STATUS ${this.status()}`);case`LIGHT`:{let e=r[0];if(e!==`1`&&e!==`0`&&e!==`T`)return o(400,`BAD`);let t=e===`T`?!this.light:e===`1`;return this.setLight(t,`bt`),a(`LIGHT ${+!!t}`)}case`DND`:return r[0]!==`1`&&r[0]!==`0`?o(400,`BAD`):(this.dnd=r[0]===`1`,this.emit(`!DND ${r[0]} src=bt`),a(`DND ${r[0]}`));case`NONCE`:{let e=G(crypto.getRandomValues(new Uint8Array(8)));return this.nonce={v:e,t:Date.now()},a(`NONCE ${e}`)}case`SIG`:return this.handleSigned(r,a,o);default:return o(404,`UNKNOWN`)}}async handleSigned(e,t,n){let r=this.lockRemaining();if(r>0)return n(429,`LOCKED`,String(r));let[i,...a]=e,o=this.nonce;if(this.nonce=null,!o||Date.now()-o.t>K.nonceTtlMs)return n(410,`NONCE`);let s=a.join(` `);if(i!==await ai(this.o.key,o.v,s)){this.fails++;let e=this.fails>=6?300:this.fails===3?30:0;return e&&(this.lockedUntil=Date.now()+e*1e3,this.emit(`!LOCK ${e}`)),n(401,`AUTH`)}this.fails=0;let[c,...l]=a;if(c===`DOOR`)return this.openDoor(`bt`)?t(`DOOR`):n(409,`BUSY`);if(c===`WELCOME`)return this.emit(`!WELCOME`),[!0,!1,!0,!1,!0].forEach((e,t)=>setTimeout(()=>this.setLight(e,`welcome`),t*150)),this.openDoor(`welcome`)?t(`WELCOME`):n(409,`BUSY`);if(c===`QUIZ`){let e=Number(l[0]),r=Number(l[1]),i=K.quizRange;return!Number.isInteger(e)||!Number.isInteger(r)||e===0||Math.abs(e)>i||Math.abs(r)>i?n(400,`BAD`):(this.quiz={a:e,b:r},t(`QUIZ a=${e} b=${r}`))}return n(404,`UNKNOWN`)}},ui=`00001101-0000-1000-8000-00805f9b34fb`,di=()=>typeof navigator<`u`&&`serial`in navigator,ea=class{constructor(e=9600){this.baudRate=e,this.kind=`web-serial`,this.label=`Web Serial (PC)`,this.port=null,this.reader=null,this.dataCb=()=>{},this.closeCb=()=>{},this.closing=!1}onData(e){this.dataCb=e}onClose(e){this.closeCb=e}async connect(){if(!di())throw Error(`Bu tarayıcı Web Serial desteklemiyor (masaüstü Chrome/Edge gerekir).`);let e=navigator.serial;this.port=await e.requestPort({allowedBluetoothServiceClassIds:[ui]}),await this.port.open({baudRate:this.baudRate}),this.closing=!1,this.readLoop()}async readLoop(){let e=new TextDecoder;try{for(;this.port?.readable;){for(this.reader=this.port.readable.getReader();;){let{value:t,done:n}=await this.reader.read();if(n)break;t&&this.dataCb(e.decode(t,{stream:!0}))}this.reader.releaseLock()}}catch{}this.closing||this.closeCb()}async disconnect(){this.closing=!0;try{await this.reader?.cancel()}catch{}try{await this.port?.close()}catch{}this.port=null}async write(e){let t=this.port?.writable?.getWriter();if(!t)throw Error(`Port kapalı`);try{await t.write(new TextEncoder().encode(e))}finally{t.releaseLock()}}},ta={bir:1,iki:2,uc:3,dort:4,bes:5,alti:6,yedi:7,sekiz:8,dokuz:9,on:10,onbes:15,yirmi:20,otuz:30,kirk:40,elli:50};function na(e){if(/\byarim saat\b/.test(e))return 30;let t=e.match(/\b(\d+|[a-z]+)\s*(dakika|dk|saat)\b/);if(!t)return null;let n=/^\d+$/.test(t[1])?Number(t[1]):ta[t[1]];return n?t[2]===`saat`?n*60:n:null}function ra(e){let t=lr(e);if(!t)return null;if(/yusuf\s*hoca\w*\s+gel/.test(t))return{kind:`welcome`};let n=/\b(kapat|kapa|sondur|kaldir|bitir|durdur)\w*/.test(t),r=/\b(ac|acik|yak|calistir|baslat)\w*/.test(t);if(/zamanlayici|sayac/.test(t)&&/(iptal|kaldir|durdur|sil)/.test(t))return{kind:`timer-cancel`};if(/rahatsiz|sessiz/.test(t))return{kind:`dnd`,on:!n};if(/isi[gk]|lamba/.test(t)){let e=na(t);if(e&&n)return{kind:`timer`,minutes:Math.min(e,480)};if(n)return{kind:`light`,on:!1};if(r)return{kind:`light`,on:!0}}return/\bkapi/.test(t)&&/\bac\w*/.test(t)&&!n?{kind:`door`}:null}var ia=()=>globalThis.SpeechRecognition??globalThis.webkitSpeechRecognition??null,aa=()=>!!ia();function oa(){return new Promise((e,t)=>{let n=ia();if(!n)return t(Error(`unsupported`));let r=new n;r.lang=`tr-TR`,r.interimResults=!1,r.maxAlternatives=1;let i=``;r.onresult=e=>{i=e.results?.[0]?.[0]?.transcript??``},r.onerror=e=>t(Error(e?.error??`error`)),r.onend=()=>e(i);try{r.start()}catch(e){t(e)}})}var sa=`modulepreload`,ca=function(e,t){return new URL(e,t).href},la={},q={},ua=function(e){return e.pathname.endsWith(`.css`)},da=function(e,t,n){if(t in e)return e[t];let r=n();if(!r){e[t]=void 0;return}let i=r.then(()=>{e[t]=void 0},n=>{throw delete e[t],n});return e[t]=i,i},J=function(e,t,n){let r=Promise.resolve();if(t&&t.length>0){let e,i=document.querySelector(`meta[property=csp-nonce]`),a=i?.nonce||i?.getAttribute(`nonce`);r=function(e){return Promise.all(e.map(e=>Promise.resolve(e).then(e=>({status:`fulfilled`,value:e}),e=>({status:`rejected`,reason:e}))))}(t.map(t=>{var r;t=ca(t,n);let i=(r=t,import.meta.resolve?new URL(import.meta.resolve(r)):new URL(r,import.meta.url)),o=ua(i);return da(la,i.href,()=>{if(e===void 0){e={all:new Set,styles:new Set};let t=document.getElementsByTagName(`link`);for(let n=t.length-1;n>=0;n--){let r=t[n];e.all.add(r.href),r.rel===`stylesheet`&&e.styles.add(r.href)}}let t=o?e.styles:e.all,n=o?q[i.href]:void 0;if(!n&&t.has(i.href))return;let r=document.createElement(`link`);if(r.rel=o?`stylesheet`:sa,o||(r.as=`script`),r.crossOrigin=``,r.href=i.href,a&&r.setAttribute(`nonce`,a),n&&delete q[i.href],n?.isConnected?n.replaceWith(r):document.head.appendChild(r),o)return new Promise((e,t)=>{let n=a=>{r.removeEventListener(`load`,n),r.removeEventListener(`error`,n),a.type===`error`?(q[i.href]=r,t(Error(`Unable to preload CSS for ${i}`))):e(a)};r.addEventListener(`load`,n),r.addEventListener(`error`,n)})})}).filter(e=>e!==void 0))}function i(e){let t=new Event(`vite:preloadError`,{cancelable:!0});if(t.payload=e,window.dispatchEvent(t),!t.defaultPrevented)throw e}return r.then(t=>{for(let e of t||[])e.status===`rejected`&&i(e.reason);return e().catch(i)})},eo=`kapi.settings.v1`,Y=`kapi.log.v1`,to=60;function no(e,t){try{let n=localStorage.getItem(e);return n?{...t,...JSON.parse(n)}:t}catch{return t}}function ro(e){try{let t=localStorage.getItem(e);return t?JSON.parse(t):[]}catch{return[]}}function io(e){let t=document.documentElement,n=e.theme===`acik`||e.theme===`otomatik`&&matchMedia(`(prefers-color-scheme: light)`).matches;t.dataset.theme=n?`acik`:`koyu`,t.style.fontSize=e.bigText?`118%`:``,document.querySelector(`meta[name=theme-color]`)?.setAttribute(`content`,n?`#f4f6fb`:`#0a1020`)}var X=new class extends EventTarget{constructor(...e){super(...e),this.session=null,this.state=null,this.settings=no(eo,{keyHex:``,haptics:!0,lastBt:null,lastKind:null,schedule:{enabled:!1,on:`08:30`,off:`17:00`},welcome:!1,theme:`otomatik`,bigText:!1,pcs:Array(14).fill(!1)}),this.log=ro(Y).filter(e=>e.t>Date.now()-to*864e5),this.raw=[],this.toasts=[],this.lightOffAt=null,this.timerHandle=null,this.voice={listening:!1,heard:``},this.pendingDoor=!1,this.clapAt=0,this.snoozeUntil=0,this.lastFired=``,this.lastWelcome=0,this.toastId=0,this.unsubs=[]}get sim(){return this.session?.transport.kind===`sim`?this.session.transport:null}changed(){this.dispatchEvent(new Event(`change`))}saveSettings(e){this.settings={...this.settings,...e};try{localStorage.setItem(eo,JSON.stringify(this.settings))}catch{}this.session?.setKey(this.keyBytes()),io(this.settings),this.changed()}keyBytes(){try{return this.settings.keyHex.length===32?ri(this.settings.keyHex):null}catch{return null}}ensureKey(){this.settings.keyHex||this.saveSettings({keyHex:oi()})}toast(e,t=`info`){let n={id:++this.toastId,text:e,tone:t};this.toasts=[...this.toasts,n],this.changed(),setTimeout(()=>{this.toasts=this.toasts.filter(e=>e.id!==n.id),this.changed()},3200)}buzz(e){if(this.settings.haptics&&`vibrate`in navigator)try{navigator.vibrate(e)}catch{}}async connect(e,t){await this.disconnect();let n;if(e===`sim`)this.ensureKey(),n=new li({key:this.keyBytes()});else if(e===`web-serial`)n=new ea;else{let{AndroidSppTransport:e}=await J(async()=>{let{AndroidSppTransport:e}=await import(`./android-spp-DT6jNPKW.js`);return{AndroidSppTransport:e}},[],import.meta.url);n=new e(t.address,t.name)}let r=new ci(n,{heartbeatMs:8e3,autoReconnect:e!==`sim`,timeoutMs:2500});r.setKey(this.keyBytes()),this.session=r,this.unsubs=[r.on(`state`,e=>{this.state=e,e.light||(this.lightOffAt=null),this.changed()}),r.on(`log`,e=>this.onLog(e)),r.on(`raw`,e=>{this.raw=[...this.raw.slice(-199),{...e,t:Date.now()}],this.changed()})],this.state=r.state,this.timerHandle??=setInterval(()=>this.checkTimer(),1e3),this.saveSettings({lastKind:e,lastBt:t??this.settings.lastBt});try{await r.connect(),r.state.legacy&&this.toast(`Eski Arduino kodu: yalnız ışık çalışır.`,`warn`)}catch(e){throw this.toast(e?.message?`Bağlanamadım: ${e.message}`:`Bağlanamadım. Cihaz açık ve yakında mı?`,`warn`),e}}async disconnect(){this.unsubs.forEach(e=>e()),this.unsubs=[];let e=this.session;if(this.session=null,this.state=null,this.lightOffAt=null,this.pendingDoor=!1,e)try{await e.disconnect()}catch{}this.changed()}onLog(e){this.log=[...this.log.slice(-999),e];try{localStorage.setItem(Y,JSON.stringify(this.log))}catch{}e.type===`light`&&e.source===`clap`&&(this.clapAt=Date.now()),e.type===`door`&&e.on&&this.buzz([30,60,30]),e.type===`conn`&&e.detail===`Bağlantı koptu`&&this.toast(`Bağlantı koptu, yeniden deniyorum.`,`warn`),this.changed()}clearLog(){this.log=[];try{localStorage.removeItem(Y)}catch{}this.changed()}async toggleLight(){if(this.session)try{this.buzz(15),await this.session.setLight(`toggle`)}catch(e){this.fail(e)}}async setLightTimer(e){this.session&&(e==null?(this.lightOffAt=null,this.changed()):(this.state?.light||await this.toggleLight(),this.state?.light&&(this.lightOffAt=Date.now()+e*6e4,this.timerHandle??=setInterval(()=>this.checkTimer(),1e3),this.changed())))}checkTimer(){this.lightOffAt!=null&&Date.now()>=this.lightOffAt&&(this.lightOffAt=null,this.state?.light&&this.session?.setLight(!1).then(()=>this.toast(`Süre doldu, ışık kapatıldı.`,`ok`)).catch(e=>this.fail(e)),this.changed()),this.checkSchedule()}checkSchedule(){let e=this.settings.schedule;if(!e.enabled||!this.session||this.state?.legacy)return;let t=new Date,n=`${String(t.getHours()).padStart(2,`0`)}:${String(t.getMinutes()).padStart(2,`0`)}`,r=t.toDateString();n===e.on&&this.lastFired!==`on ${r}`&&(this.lastFired=`on ${r}`,this.scene(`ders`)),n===e.off&&this.lastFired!==`off ${r}`&&(this.lastFired=`off ${r}`,this.scene(`bitti`))}snooze(){this.snoozeUntil=Date.now()+36e5,this.changed()}setPc(e,t){let n=[...this.settings.pcs];n[e]=t,this.saveSettings({pcs:n})}setAllPcs(e){this.saveSettings({pcs:this.settings.pcs.map(()=>e)})}saveSchedule(e){this.saveSettings({schedule:{...this.settings.schedule,...e}})}async toggleDnd(e){if(this.session&&!this.state?.legacy)try{this.buzz(15),await this.session.setDnd(e??!this.state?.dnd)}catch(e){this.fail(e)}}async scene(e){if(this.session)try{e===`ders`?(await this.session.setLight(!0),this.state?.legacy||await this.session.setDnd(!0),this.toast(`Ders modu: ışık açık, alkış kapalı.`,`ok`)):(this.lightOffAt=null,await this.session.setLight(!1),this.state?.legacy||await this.session.setDnd(!1),this.toast(`Ders bitti: ışık kapandı, alkış açık.`,`ok`))}catch(e){this.fail(e)}}get voiceOk(){return aa()}async listen(){if(this.session&&!this.voice.listening){if(!aa())return this.toast(`Bu cihazda sesli komut desteklenmiyor. Chrome kullan.`,`warn`);this.voice={listening:!0,heard:``},this.buzz(20),this.changed();try{let e=await oa();if(this.voice={listening:!1,heard:e},this.changed(),setTimeout(()=>{this.voice.heard===e&&(this.voice={...this.voice,heard:``},this.changed())},4e3),!e)return this.toast(`Bir şey duyamadım, tekrar dene.`,`warn`);let t=ra(e);if(!t)return this.toast(`Anlayamadım: “${e}”`,`warn`);await this.runVoice(t)}catch(e){this.voice={listening:!1,heard:``},this.toast(e?.message===`not-allowed`?`Mikrofon izni gerekli.`:`Sesi alamadım, tekrar dene.`,`warn`),this.changed()}}}async runVoice(e){switch(e.kind){case`light`:return this.session?.setLight(e.on).catch(e=>this.fail(e));case`dnd`:return this.toggleDnd(e.on);case`timer`:return await this.setLightTimer(e.minutes),this.toast(`Işık ${e.minutes} dk sonra kapanacak.`,`ok`);case`timer-cancel`:return this.setLightTimer(null);case`welcome`:return this.welcome();case`door`:this.pendingDoor=!0,this.changed()}}async welcome(e=!1){if(this.session){if(!e&&!this.settings.welcome)return this.toast(`Sesle kapı açma kapalı. Ayarlar'dan açabilirsin.`,`warn`);if(this.state?.dnd)return this.toast(`Rahatsız etme açıkken sesle kapı açılmaz.`,`warn`);if(!e&&Date.now()-this.lastWelcome<6e5)return this.toast(`Az önce açıldı, 10 dakika sonra tekrar dene.`,`warn`);this.lastWelcome=Date.now();try{this.buzz([40,40,40]),await this.session.welcome(),this.toast(`Hoş geldin: kapı ve ışık açıldı.`,`ok`)}catch(e){this.lastWelcome=0,this.fail(e)}}}async openDoor(){if(!this.session)return!1;try{return await this.session.openDoor(),!0}catch(e){return this.fail(e),!1}}async setQuiz(e,t){if(this.session)try{await this.session.setQuiz(e,t),this.toast(`Fonksiyon değiştirildi.`,`ok`)}catch(e){this.fail(e)}}fail(e){let t=e instanceof W?e.code:-1,n={0:`Cihaz cevap vermedi. Bluetooth menzilinde misin?`,400:`Cihaz komutu anlamadı.`,401:`İmza tutmadı. Bu telefonun anahtarı cihazdakiyle aynı değil (Ayarlar).`,404:`Cihaz bu komutu bilmiyor. Firmware güncel mi?`,409:`Kapı zaten açık.`,410:`Güvenlik kodunun süresi doldu, tekrar dene.`,426:`Kapıyı uygulamadan açmak için Arduino'ya v1.1 yüklenmeli.`,429:`Çok fazla hatalı deneme. Kilit süresi bitince tekrar dene.`};if(t===401&&!this.session?.hasKey)return this.toast(`Önce Ayarlar'dan cihaz anahtarını gir.`,`warn`);this.toast(n[t]??`Beklenmeyen hata: ${String(e?.message??e)}`,`warn`),this.buzz([80,40,80])}};io(X.settings),matchMedia(`(prefers-color-scheme: light)`).addEventListener?.(`change`,()=>io(X.settings));var Z=class extends R{constructor(...e){super(...e),this.onChange=()=>this.requestUpdate()}connectedCallback(){super.connectedCallback(),X.addEventListener(`change`,this.onChange)}disconnectedCallback(){X.removeEventListener(`change`,this.onChange),super.disconnectedCallback()}},Q=o`
  :host { display: block; color: var(--metin); font-family: var(--yazi); }
  * { box-sizing: border-box; }
  button { font: inherit; color: inherit; cursor: pointer; }
  button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--odak); outline-offset: 2px; }
  .math { font-family: var(--matematik); font-style: italic; font-feature-settings: 'lnum'; }
  .muted { color: var(--soluk); }
  .btn {
    border: 1px solid var(--cizgi); background: var(--yuzey-2); border-radius: 10px;
    padding: 10px 14px; font-weight: 550; min-height: 44px;
  }
  .btn:hover { border-color: var(--cizgi-guclu); }
  .btn.primary { background: var(--mercan); color: #1d0a08; border-color: transparent; font-weight: 650; }
  .btn.danger { color: var(--alarm); }
  .btn[disabled] { opacity: .45; cursor: not-allowed; }
  h2 { font-size: 1.35rem; font-weight: 650; letter-spacing: -0.01em; margin: 0 0 4px; }
  h3 { font-size: 1rem; font-weight: 620; margin: 0 0 8px; }
  p { margin: 0; line-height: 1.5; }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`;function ao(e,t,n,r=0){if(!t||n<r)return!1;let i=null,a=0;for(let t of e)t.type!==`conn`&&(a=Math.max(a,t.t),t.type===`light`&&(i=t.on?t.t:null));return i!=null&&n-i>27e5&&n-a>27e5}var oo=(e,t)=>`${e===1?``:e===-1?`−`:e}x ${t<0?`−`:`+`} ${Math.abs(t)}`;function $(e){let t={app:`Telefondan`,clap:`Alkışla`,keypad:`Tuş takımından`,unknown:``}[e.source??`unknown`];switch(e.type){case`light`:return`${t} ışık ${e.on?`açıldı`:`kapandı`}`.trim();case`door`:return`${t} kapı açıldı`.trim();case`quiz`:return e.result===`ok`?`Tuş takımında doğru cevap`:e.result===`fail`?`Tuş takımında yanlış cevap`:`Tuş takımında süre doldu`;case`dnd`:return`${t} rahatsız etme ${e.on?`açıldı`:`kapandı`}`.trim();case`lock`:return`Hatalı denemeler: ${e.detail}`;default:return e.detail??``}}var so=e=>new Date(e).toLocaleTimeString(`tr-TR`,{hour:`2-digit`,minute:`2-digit`}),co=class extends Z{static{this.properties={editing:{state:!0},a:{state:!0},b:{state:!0},now:{state:!0}}}constructor(){super(),this.tick=null,this.tapDoor=()=>{let e=this.doorBlocked();if(e)return X.toast(e,`warn`);X.state?.door||(X.buzz(20),X.openDoor())},this.editing=!1,this.a=6,this.b=1,this.now=Date.now()}connectedCallback(){super.connectedCallback(),this.tick=setInterval(()=>this.now=Date.now(),1e3)}disconnectedCallback(){this.tick&&clearInterval(this.tick),super.disconnectedCallback()}lockLeft(){return Math.max(0,Math.ceil(((X.state?.lockedUntil??0)-this.now)/1e3))}doorBlocked(){let e=X.state;return e?.connected?e.legacy?`Arduino kodu güncellenmeli`:X.settings.keyHex?this.lockLeft()?`${this.lockLeft()} sn bekle`:null:`Ayarlar'dan anahtar ekle`:`Bağlı değil`}startEdit(){let e=X.state?.quiz??{a:6,b:1};this.a=e.a,this.b=e.b,this.editing=!0}async saveEdit(){if(!Number.isInteger(this.a)||!Number.isInteger(this.b)||this.a===0||Math.abs(this.a)>99||Math.abs(this.b)>99)return X.toast(`a 0 olamaz; a ve b −99 ile 99 arasında tam sayı olmalı.`,`warn`);await X.setQuiz(this.a,this.b),X.state?.quiz.a===this.a&&X.state.quiz.b===this.b&&(this.editing=!1)}lightSince(){if(!X.state?.light)return null;for(let e=X.log.length-1;e>=0;e--){let t=X.log[e];if(t.type===`light`)return t.on?t.t:null}return null}today(){let e=new Date;e.setHours(0,0,0,0);let t=X.log.filter(t=>t.t>=e.getTime()),n=t.filter(e=>e.type===`door`&&e.on).length,r=t.filter(e=>e.type===`light`),i=0,a=null;for(let e of r)e.on&&a==null&&(a=e.t),!e.on&&a!=null&&(i+=e.t-a,a=null);a!=null&&X.state?.light&&(i+=this.now-a);let o=Array.from({length:24},(e,n)=>t.filter(e=>e.type!==`conn`&&new Date(e.t).getHours()===n).length);return{doors:n,ms:i,turns:r.filter(e=>e.on).length,hours:o}}dur(e){let t=Math.round(e/6e4);return t<60?`${t} dk`:`${Math.floor(t/60)} sa ${t%60} dk`}mmss(e){let t=Math.max(0,Math.ceil(e/1e3));return`${Math.floor(t/60)}:${String(t%60).padStart(2,`0`)}`}led(e,t,n,r=``){return k`<div class="led ${e?`on`:``}" style="--c:${t}"><i></i><span>${n}</span>${r?k`<small>${r}</small>`:``}</div>`}render(){let e=X.state,t=e?.quiz??{a:6,b:1},n=!!e?.connected,r=!!e?.door,i=!!e?.light,a=this.lockLeft(),o=!!X.settings.keyHex,s=n&&!e.legacy,c=this.doorBlocked(),l=X.log.filter(e=>e.type!==`conn`).slice(-4).reverse(),u=l[0];X.settings.schedule;let d=this.lightSince(),f=d!=null&&this.now-d>36e5;return k`
      <section class="leds" aria-label="Anlık durum">
        ${this.led(n,`var(--tamam)`,`Bağlantı`,n?e.rttMs==null?`Hazır`:`${e.rttMs} ms`:`Yok`)}
        ${this.led(i,`var(--isik)`,`Işık`,i?`Açık`:`Kapalı`)}
        ${this.led(r,`var(--tamam)`,`Kapı`,r?`Açık`:`Kilitli`)}
        ${this.led(o&&!a,a?`var(--alarm)`:`var(--tamam)`,a?`Kilit`:`Anahtar`,a?`${a} sn`:o?`Tamam`:`Yok`)}
      </section>

      ${ao(X.log,i,this.now,X.snoozeUntil)?k`
        <div class="empty-hint" role="status">
          <span>Oda boş olabilir, ışık uzun süredir açık.</span>
          <div><button class="btn primary" @click=${()=>X.toggleLight()}>Işığı kapat</button><button class="btn" @click=${()=>X.snooze()}>1 saat sonra sor</button></div>
        </div>`:``}

      <div class="grid">
        <button class="tile light ${i?`on`:``}" ?disabled=${!n} role="switch" aria-checked=${i?`true`:`false`}
          @click=${()=>{X.buzz(15),X.toggleLight()}}>
          ${this.now-X.clapAt<1100?k`<i class="clap"></i><span class="clap-tag">Alkış</span>`:``}
          <svg class="bulb" viewBox="0 0 24 24" aria-hidden="true"><g class="rays"><path d="M2.5 9H1M21.5 9H23M4.6 2.6 3.5 1.5M19.4 2.6l1.1-1.1M12 .2V-1"/></g><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>
          <strong>Işık</strong>
          <span class="state">${i?`Açık`:`Kapalı`}</span>
          <span class="hint">${i?f?`1 saatten uzun açık · kapatmak için dokun`:`Kapatmak için dokun`:`Açmak için dokun`}</span>
        </button>

        <button class="tile door ${r?`open`:``} ${c&&!r?`blocked`:``}" aria-disabled=${c&&!r?`true`:`false`} @click=${this.tapDoor}>
          ${r?k`<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="100"/></svg>`:``}
          <svg class="doorsvg ${r?`open`:``}" viewBox="0 0 24 24" aria-hidden="true">
            <rect class="gap" x="5" y="3" width="14" height="18" rx="1"/>
            <path d="M3 21h18"/>
            <g class="leaf"><rect x="5" y="3" width="14" height="18" rx="1"/><circle cx="16.5" cy="12.5" r=".9"/></g>
          </svg>
          <strong>Kapı</strong>
          <span class="state">${r?`Açık`:`Kilitli`}</span>
          <span class="hint">${r?`Birazdan kilitlenir`:c??`Açmak için dokun`}</span>
        </button>
      </div>

      <section class="scenes" aria-label="Hazır modlar">
        <button class="scene" ?disabled=${!n} @click=${()=>X.scene(`ders`)}><b>Ders başladı</b><span>Işık açık, alkış kapalı</span></button>
        <button class="scene" ?disabled=${!n} @click=${()=>X.scene(`bitti`)}><b>Ders bitti</b><span>Işık kapalı, alkış açık</span></button>
        <button class="scene wide" ?disabled=${!n||!!c} @click=${()=>X.welcome(!0)}><b>Yusuf hoca geldi</b><span>${c??`Kapı açılır, ışık iki kez yanıp söner`}</span></button>
      </section>

      ${(()=>{let e=this.today(),t=Math.max(1,...e.hours),n=new Date(this.now).getHours();return k`
      <section class="today" aria-label="Bugün">
        <div><b>${e.doors}</b><span>kapı açıldı</span></div>
        <div><b>${e.turns}</b><span>kez ışık yandı</span></div>
        <div><b>${this.dur(e.ms)}</b><span>ışık açık kaldı</span></div>
        <div class="bars" aria-hidden="true">${e.hours.map((e,r)=>k`<i class=${r===n?`now`:``} style="height:${e?6+e/t*26:3}px; opacity:${e?1:.35}"></i>`)}<small>Bugün, saat saat</small></div>
      </section>`})()}

      ${X.pendingDoor?k`
        <div class="sheet" role="alertdialog" aria-label="Kapıyı aç">
          <p><strong>Kapı açılsın mı?</strong><br><span class="muted small">Sesle gelen kapı komutları onay ister.</span></p>
          <div class="row"><button class="btn primary" @click=${()=>{X.pendingDoor=!1,X.changed(),this.tapDoor()}}>Aç</button><button class="btn" @click=${()=>{X.pendingDoor=!1,X.changed()}}>Vazgeç</button></div>
        </div>`:``}

      ${u?k`<p class="last">Son işlem: ${$(u).toLowerCase()} · ${so(u.t)}</p>`:``}

      <section class="card fn">
        <div class="fn-head">
          <span class="label">Kapı sorusu</span>
          ${this.editing?``:k`<button class="link" ?disabled=${!s} @click=${this.startEdit}>Değiştir</button>`}
        </div>
        ${this.editing?k`
            <div class="edit">
              <span class="math">f(x) =</span>
              <input type="number" inputmode="numeric" aria-label="a" .value=${String(this.a)} @input=${e=>this.a=Number(e.target.value)} />
              <span class="math">x +</span>
              <input type="number" inputmode="numeric" aria-label="b" .value=${String(this.b)} @input=${e=>this.b=Number(e.target.value)} />
            </div>
            <p class="muted small">Örnek: x = 3 için cevap ${this.a*3+this.b}</p>
            <div class="row">
              <button class="btn primary" @click=${this.saveEdit}>Kaydet</button>
              <button class="btn" @click=${()=>this.editing=!1}>Vazgeç</button>
            </div>`:k`<p class="math big">f(x) = ${oo(t.a,t.b)}</p>
                 ${n&&!s?k`<p class="muted small">Değiştirmek için Arduino kodu güncellenmeli.</p>`:``}`}
      </section>

      <div class="say-bubble ${X.voice.listening||X.voice.heard?`show`:``}" aria-live="polite">
        ${X.voice.listening?`Dinliyorum…`:X.voice.heard?k`“${X.voice.heard}”`:``}
      </div>
      <button class="fab ${X.voice.listening?`on`:``}" ?disabled=${!n} @click=${()=>X.listen()} aria-label="Sesli komut ver" title="Sesli komut">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/></svg>
      </button>

      <section class="recent">
        <h3>Son olaylar</h3>
        ${l.length?k`<ul>${l.map(e=>k`<li class=${e.type}><i></i><span>${$(e)}</span><time>${so(e.t)}</time></li>`)}</ul>`:k`<p class="muted">Henüz olay yok.</p>`}
      </section>
    `}static{this.styles=[Q,o`
    :host { display: grid; gap: 16px; padding-bottom: 24px; }

    /* anlık durum ışıkları */
    .leds { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 20px; padding: 14px 6px; }
    .led { display: grid; justify-items: center; gap: 2px; text-align: center; min-width: 0; }
    .led i { width: 12px; height: 12px; border-radius: 50%; background: #2a313c; transition: background .3s, box-shadow .3s; margin-bottom: 4px; }
    .led.on i { background: var(--c); box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 22%, transparent), 0 0 14px var(--c); }
    .led span { font-size: .8rem; color: var(--soluk); }
    .led small { font-size: .78rem; color: var(--metin); font-variant-numeric: tabular-nums; white-space: nowrap; }

    /* ışık ve kapı */
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .tile {
      display: grid; justify-items: center; align-content: center; gap: 2px; text-align: center; min-height: 210px; padding: 20px 12px;
      background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 24px; transition: border-color .3s, box-shadow .3s, background .3s;
    }
    .empty-hint { display: grid; gap: 10px; padding: 14px 16px; border: 1px solid color-mix(in srgb, var(--isik) 50%, var(--cizgi)); background: color-mix(in srgb, var(--isik) 9%, var(--yuzey)); border-radius: 18px; }
    .empty-hint div { display: flex; gap: 8px; flex-wrap: wrap; }
    .tile svg { overflow: visible; }
    .bulb .rays { opacity: 0; stroke-width: 1.6; transition: opacity .35s; }
    .light.on .bulb .rays { opacity: 1; animation: isin 2.4s ease-in-out infinite alternate; }
    @keyframes isin { from { opacity: .45; } to { opacity: 1; } }
    .light.on .bulb path:not(:first-child) { fill: color-mix(in srgb, var(--isik) 28%, transparent); transition: fill .35s; }
    .doorsvg .gap { fill: transparent; transition: fill .4s; }
    .doorsvg.open .gap { fill: color-mix(in srgb, var(--tamam) 30%, transparent); }
    .doorsvg .leaf { transform-box: fill-box; transform-origin: left center; transition: transform .45s cubic-bezier(.3,.8,.3,1); fill: var(--yuzey-2); }
    .doorsvg .leaf circle { fill: currentColor; stroke: none; }
    .doorsvg.open .leaf { transform: skewY(-9deg) scaleX(.2); }
    .light { overflow: hidden; }
    .clap { position: absolute; left: 50%; top: 38%; width: 40px; height: 40px; margin: -20px 0 0 -20px; border-radius: 50%; border: 2px solid var(--mercan); animation: dalga 1.1s ease-out forwards; pointer-events: none; }
    @keyframes dalga { from { transform: scale(.5); opacity: .9; } to { transform: scale(5); opacity: 0; } }
    .clap-tag { position: absolute; top: 10px; left: 12px; font-size: .72rem; font-weight: 650; color: var(--mercan); }
    .tile { cursor: pointer; position: relative; }
    .ring { position: absolute; top: 12px; right: 12px; width: 26px; height: 26px; fill: none; stroke: var(--tamam); stroke-width: 9; stroke-linecap: round; transform: rotate(-90deg); margin: 0; }
    .ring circle { stroke-dasharray: 100; animation: bosal 1.5s linear forwards; }
    @keyframes bosal { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
    .tile:hover:not([disabled]) { border-color: var(--cizgi-guclu); }
    .tile:active:not([disabled]) { transform: scale(.975); transition: transform .08s; }
    .tile svg { width: 56px; height: 56px; fill: none; stroke: var(--soluk); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; margin-bottom: 10px; transition: stroke .3s, filter .3s; }
    .tile strong { font-size: 1.1rem; }
    .tile .state { font-size: 1.5rem; font-weight: 650; color: var(--soluk); transition: color .3s; }
    .tile .hint { font-size: .82rem; color: var(--soluk); margin-top: 6px; }
    .tile[disabled] { opacity: .5; }

    .light.on { border-color: color-mix(in srgb, var(--isik) 55%, var(--cizgi)); background: radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, var(--isik) 16%, var(--yuzey)), var(--yuzey)); box-shadow: 0 0 36px color-mix(in srgb, var(--isik) 18%, transparent); }
    .light.on svg { stroke: var(--isik); filter: drop-shadow(0 0 10px var(--isik)); }
    .light.on .state { color: var(--isik); }

    .door.open { border-color: color-mix(in srgb, var(--tamam) 55%, var(--cizgi)); background: radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, var(--tamam) 15%, var(--yuzey)), var(--yuzey)); box-shadow: 0 0 36px color-mix(in srgb, var(--tamam) 16%, transparent); }
    .door.open svg { stroke: var(--tamam); filter: drop-shadow(0 0 10px var(--tamam)); }
    .door.open .state { color: var(--tamam); }
    .door.blocked { opacity: .65; }

    .times { display: flex; gap: 10px; }
    .times label { flex: 1; display: grid; gap: 6px; color: var(--soluk); font-size: .85rem; }
    .times input { min-height: 46px; border-radius: 12px; border: 1px solid var(--cizgi-guclu); background: var(--gece); color: var(--metin); font: 600 1.05rem var(--yazi); padding: 0 12px; }
    .scenes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .scene.wide { grid-column: 1 / -1; border-color: color-mix(in srgb, var(--mercan) 40%, var(--cizgi)); }
    .scene { text-align: left; display: grid; gap: 2px; padding: 14px 16px; background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 18px; transition: border-color .2s; }
    .scene:hover:not([disabled]) { border-color: var(--mercan); }
    .scene[disabled] { opacity: .45; }
    .scene b { font-size: 1rem; }
    .scene span { color: var(--soluk); font-size: .8rem; }
    .dnd.on { border-color: color-mix(in srgb, var(--mercan) 60%, var(--cizgi)); background: linear-gradient(135deg, color-mix(in srgb, var(--mercan) 10%, var(--yuzey)), var(--yuzey)); }
    .dnd-row { display: flex; justify-content: space-between; align-items: center; gap: 14px; }
    .sw input { appearance: none; width: 52px; height: 30px; border-radius: 999px; background: var(--cizgi-guclu); position: relative; transition: background .2s; cursor: pointer; margin: 0; }
    .sw input::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: var(--metin); transition: transform .2s; }
    .sw input:checked { background: var(--mercan); }
    .sw input:checked::after { transform: translateX(22px); background: #1d0a08; }
    .sw input[disabled] { opacity: .4; cursor: not-allowed; }
    .mic-row { display: flex; align-items: center; gap: 16px; margin-top: 8px; }
    .mic { width: 64px; height: 64px; flex: none; border-radius: 50%; border: 1px solid var(--cizgi-guclu); background: var(--yuzey-2); display: grid; place-items: center; transition: background .2s; }
    .mic svg { width: 28px; height: 28px; fill: none; stroke: var(--metin); stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    .mic.on { background: var(--mercan); border-color: transparent; animation: dinle 1.1s ease-in-out infinite alternate; }
    .mic.on svg { stroke: #1d0a08; }
    .mic[disabled] { opacity: .45; }
    @keyframes dinle { to { box-shadow: 0 0 0 10px color-mix(in srgb, var(--mercan) 18%, transparent); } }
    .fab { position: fixed; right: 18px; bottom: calc(18px + env(safe-area-inset-bottom)); width: 62px; height: 62px; border-radius: 50%; border: none; z-index: 4; display: grid; place-items: center; background: var(--mercan); box-shadow: 0 12px 30px color-mix(in srgb, var(--mercan) 38%, transparent); transition: transform .15s; }
    .fab:active:not([disabled]) { transform: scale(.94); }
    .fab svg { width: 26px; height: 26px; fill: none; stroke: #1d0a08; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .fab[disabled] { opacity: .4; box-shadow: none; }
    .fab.on { animation: dinle 1.1s ease-in-out infinite alternate; }
    .say-bubble { position: fixed; right: 18px; bottom: calc(92px + env(safe-area-inset-bottom)); max-width: min(70vw, 300px); background: var(--yuzey-2); border: 1px solid var(--cizgi-guclu); border-radius: 16px 16px 4px 16px; padding: 10px 14px; font-size: .95rem; font-weight: 540; color: var(--metin); opacity: 0; transform: translateY(6px); pointer-events: none; transition: opacity .2s, transform .2s; z-index: 4; }
    .say-bubble.show { opacity: 1; transform: none; }
    .say { font-size: 1.1rem; font-weight: 560; margin-bottom: 4px; }
    .sheet { position: fixed; left: 16px; right: 90px; bottom: calc(18px + env(safe-area-inset-bottom)); max-width: 520px; margin: 0 auto; background: var(--yuzey-2); border: 1px solid var(--mercan); border-radius: 20px; padding: 18px; display: grid; gap: 12px; z-index: 5; box-shadow: 0 20px 50px #0009; }
    .timer .chips { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
    .chip { border: 1px solid var(--cizgi-guclu); background: var(--yuzey-2); border-radius: 999px; padding: 0 16px; min-height: 42px; font-weight: 560; transition: background .2s, border-color .2s; }
    .chip:hover:not([disabled]) { border-color: var(--mercan); }
    .chip[disabled] { opacity: .45; cursor: not-allowed; }
    .count { font-size: 1.15rem; margin-top: 6px; }
    .count .math { font-style: normal; font-size: 1.9rem; font-weight: 600; color: var(--isik); margin-right: 6px; font-variant-numeric: tabular-nums; }

    .today { display: grid; grid-template-columns: repeat(3, 1fr); border: 1px solid var(--cizgi); border-radius: 20px; background: var(--yuzey); }
    .today div { display: grid; gap: 2px; padding: 16px 10px; text-align: center; }
    .today div + div { border-left: 1px solid var(--cizgi); }
    .today .bars { grid-column: 1 / -1; border-left: none; border-top: 1px solid var(--cizgi); display: flex; align-items: flex-end; gap: 3px; height: 70px; padding: 12px 14px 22px; position: relative; text-align: left; }
    .bars i { flex: 1; background: var(--cizgi-guclu); border-radius: 2px; }
    .bars i.now { background: var(--mercan); }
    .bars small { position: absolute; left: 14px; bottom: 5px; color: var(--soluk); font-size: .72rem; }
    .today b { font-size: 1.35rem; font-weight: 650; font-variant-numeric: tabular-nums; }
    .today span { color: var(--soluk); font-size: .8rem; }

    .last { color: var(--soluk); font-size: .9rem; margin: -4px 2px 0; }

    .card { background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 20px; padding: 18px; display: grid; gap: 4px; }
    .label { color: var(--soluk); font-size: .9rem; }
    .fn-head { display: flex; justify-content: space-between; align-items: center; }
    .link { background: none; border: none; color: var(--metin); font-weight: 600; padding: 6px 0; min-height: 36px; }
    .link[disabled] { color: var(--soluk); cursor: not-allowed; }
    .big { font-size: 2rem; margin: 6px 0 0; }
    .edit { display: flex; align-items: center; gap: 8px; font-size: 1.5rem; margin: 8px 0 4px; flex-wrap: wrap; }
    .edit input { width: 84px; min-height: 48px; font: 600 1.3rem var(--yazi); text-align: center; border-radius: 10px; border: 1px solid var(--cizgi-guclu); background: var(--gece); color: var(--metin); }
    .edit input::-webkit-inner-spin-button { -webkit-appearance: none; }
    .edit input { -moz-appearance: textfield; }
    .row { display: flex; gap: 8px; margin-top: 10px; }
    .small { font-size: .85rem; }

    .recent h3 { color: var(--soluk); font-weight: 560; font-size: .9rem; margin: 6px 0 2px; }
    .recent ul { list-style: none; margin: 0; padding: 0; }
    .recent li { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--cizgi); }
    .recent li i { width: 8px; height: 8px; border-radius: 50%; background: var(--cizgi-guclu); flex: none; }
    .recent li.light i { background: var(--isik); }
    .recent li.door i { background: var(--tamam); }
    .recent li.lock i, .recent li.quiz i { background: var(--alarm); }
    .recent li span { flex: 1; }
    .recent time { color: var(--soluk); font-variant-numeric: tabular-nums; }
  `]}};customElements.define(`kontrol-view`,co);var lo=[[`all`,`Hepsi`],[`door`,`Kapı`],[`light`,`Işık`]],uo=class extends Z{static{this.properties={filter:{state:!0},confirming:{state:!0}}}constructor(){super(),this.filter=`all`,this.confirming=!1}exportCsv(){let e=[[`zaman`,`olay`],...X.log.filter(e=>e.type!==`conn`).map(e=>[new Date(e.t).toLocaleString(`tr-TR`),$(e)])].map(e=>e.map(e=>`"${String(e).replace(/"/g,`""`)}"`).join(`;`)).join(`
`),t=document.createElement(`a`);t.href=URL.createObjectURL(new Blob([`﻿`+e],{type:`text/csv`})),t.download=`kapi-gecmisi-${new Date().toISOString().slice(0,10)}.csv`,t.click(),setTimeout(()=>URL.revokeObjectURL(t.href),1e3)}render(){let e=X.log.filter(e=>e.type!==`conn`&&(this.filter===`all`||e.type===this.filter)).slice().reverse(),t=new Map;for(let n of e){let e=new Date(n.t).toLocaleDateString(`tr-TR`,{weekday:`long`,day:`numeric`,month:`long`});(t.get(e)??t.set(e,[]).get(e)).push(n)}return k`
      <div class="head">
        <h2>Geçmiş</h2>
        <div class="seg" role="group" aria-label="Süz">
          ${lo.map(([e,t])=>k`<button aria-pressed=${this.filter===e} @click=${()=>this.filter=e}>${t}</button>`)}
        </div>
      </div>

      ${e.length===0?k`<p class="empty muted">Kayıt yok.</p>`:[...t].map(([e,t])=>k`
            <h3>${e}</h3>
            <ul>${t.map(e=>k`<li><span>${$(e)}</span><time>${so(e.t)}</time></li>`)}</ul>`)}

      <div class="actions">
        <button class="btn" ?disabled=${!e.length} @click=${this.exportCsv}>Excel'e aktar (CSV)</button>
        ${this.confirming?k`<button class="btn danger" @click=${()=>{X.clearLog(),this.confirming=!1}}>Evet, geçmişi sil</button>
                 <button class="btn" @click=${()=>this.confirming=!1}>Vazgeç</button>`:k`<button class="btn" ?disabled=${!X.log.length} @click=${()=>this.confirming=!0}>Geçmişi sil</button>`}
      </div>
      <p class="muted small">Kayıtlar yalnızca bu cihazda tutulur, 60 gün sonra silinir.</p>
    `}static{this.styles=[Q,o`
    :host { padding-bottom: 24px; }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
    .seg { display: inline-flex; background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 999px; padding: 3px; }
    .seg button { border: none; background: none; padding: 6px 14px; border-radius: 999px; color: var(--soluk); min-height: 34px; }
    .seg button[aria-pressed='true'] { background: var(--mercan); color: #1d0a08; font-weight: 650; }
    h3 { color: var(--soluk); font-weight: 560; font-size: .9rem; margin: 18px 0 2px; }
    ul { list-style: none; margin: 6px 0 0; padding: 0 16px; background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 20px; }
    li { display: flex; justify-content: space-between; gap: 12px; padding: 13px 0; border-bottom: 1px solid var(--cizgi); }
    li:last-child { border-bottom: none; }
    time { color: var(--soluk); font-variant-numeric: tabular-nums; }
    .empty { padding: 40px 0; }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 22px 0 10px; }
    .small { font-size: .85rem; }
  `]}};customElements.define(`defter-view`,uo);var es=class extends Z{static{this.properties={now:{state:!0}}}constructor(){super(),this.tick=null,this.now=Date.now()}connectedCallback(){super.connectedCallback(),this.tick=setInterval(()=>this.now=Date.now(),1e3)}disconnectedCallback(){this.tick&&clearInterval(this.tick),super.disconnectedCallback()}mmss(e){let t=Math.max(0,Math.ceil(e/1e3));return`${Math.floor(t/60)}:${String(t%60).padStart(2,`0`)}`}render(){let e=X.state,t=!!e?.connected,n=t&&!e.legacy,r=X.settings.schedule;return k`
      <h2>Otomasyon</h2>
      <section class="card dnd ${e?.dnd?`on`:``}">
        <div class="dnd-row">
          <div><span class="label">Rahatsız etme</span><p class="muted small">${n?`Açıkken alkış ışığı değiştirmez, oda sessiz kalır.`:`Arduino kodu güncellenince çalışır.`}</p></div>
          <label class="sw"><input type="checkbox" role="switch" ?disabled=${!n} .checked=${!!e?.dnd} @change=${e=>X.toggleDnd(e.target.checked)} aria-label="Rahatsız etme modu" /></label>
        </div>
      </section>

      <section class="card schedule">
        <div class="dnd-row">
          <div><span class="label">Ders saatleri</span>
            <p class="muted small">${r.enabled?`${r.on}'de ışık açılır, ${r.off}'de kapanır.`:`Açılış ve kapanış saatini ayarla. Uygulama açık olmalı.`}</p></div>
          <label class="sw"><input type="checkbox" role="switch" aria-label="Ders saatleri" ?disabled=${!t} .checked=${r.enabled} @change=${e=>X.saveSchedule({enabled:e.target.checked})} /></label>
        </div>
        ${r.enabled?k`<div class="times">
          <label>Açılış<input type="time" .value=${r.on} @change=${e=>X.saveSchedule({on:e.target.value})} /></label>
          <label>Kapanış<input type="time" .value=${r.off} @change=${e=>X.saveSchedule({off:e.target.value})} /></label>
        </div>`:``}
      </section>

      <section class="card timer">
        <div class="fn-head">
          <span class="label">Işık zamanlayıcı</span>
          ${X.lightOffAt?k`<button class="link" @click=${()=>X.setLightTimer(null)}>İptal</button>`:``}
        </div>
        ${X.lightOffAt?k`<p class="count"><span class="math">${this.mmss(X.lightOffAt-this.now)}</span> sonra ışık kapanır</p>`:k`<div class="chips">${[[15,`15 dk`],[30,`30 dk`],[60,`1 saat`],[120,`2 saat`]].map(([e,n])=>k`<button class="chip" ?disabled=${!t} @click=${()=>X.setLightTimer(e)}>${n}</button>`)}</div>
                 <p class="muted small">Süre dolunca ışık kendiliğinden kapanır. Uygulama açık kalmalı.</p>`}
      </section>
    `}static{this.styles=[Q,o`
    :host { display: grid; gap: 14px; padding-bottom: 24px; }
    h2 { margin: 0 2px; }
    .times { display: flex; gap: 10px; }
    .times label { flex: 1; display: grid; gap: 6px; color: var(--soluk); font-size: .85rem; }
    .times input { min-height: 46px; border-radius: 12px; border: 1px solid var(--cizgi-guclu); background: var(--gece); color: var(--metin); font: 600 1.05rem var(--yazi); padding: 0 12px; }
    .dnd.on { border-color: color-mix(in srgb, var(--mercan) 60%, var(--cizgi)); background: linear-gradient(135deg, color-mix(in srgb, var(--mercan) 10%, var(--yuzey)), var(--yuzey)); }
    .dnd-row { display: flex; justify-content: space-between; align-items: center; gap: 14px; }
    .sw input { appearance: none; width: 52px; height: 30px; border-radius: 999px; background: var(--cizgi-guclu); position: relative; transition: background .2s; cursor: pointer; margin: 0; }
    .sw input::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: var(--metin); transition: transform .2s; }
    .sw input:checked { background: var(--mercan); }
    .sw input:checked::after { transform: translateX(22px); background: #1d0a08; }
    .sw input[disabled] { opacity: .4; cursor: not-allowed; }
    .timer .chips { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
    .chip { border: 1px solid var(--cizgi-guclu); background: var(--yuzey-2); border-radius: 999px; padding: 0 16px; min-height: 42px; font-weight: 560; transition: background .2s, border-color .2s; }
    .chip:hover:not([disabled]) { border-color: var(--mercan); }
    .chip[disabled] { opacity: .45; cursor: not-allowed; }
    .count { font-size: 1.15rem; margin-top: 6px; }
    .count .math { font-style: normal; font-size: 1.9rem; font-weight: 600; color: var(--isik); margin-right: 6px; font-variant-numeric: tabular-nums; }
    .card { background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 20px; padding: 18px; display: grid; gap: 4px; }
    .label { color: var(--soluk); font-size: .9rem; }
    .fn-head { display: flex; justify-content: space-between; align-items: center; }
    .link { background: none; border: none; color: var(--metin); font-weight: 600; padding: 6px 0; min-height: 36px; }
    .link[disabled] { color: var(--soluk); cursor: not-allowed; }
    .small { font-size: .85rem; }
  `]}};customElements.define(`otomasyon-view`,es);var ts=14,ns=class extends Z{render(){let e=X.state,t=!!e?.light,n=!!e?.door,r=Array.from({length:ts},(e,t)=>!!X.settings.pcs[t]);return k`
      <div class="head"><h2>Oda</h2><span class="muted">${r.filter(Boolean).length} / ${ts} bilgisayar açık</span></div>

      <section class="room ${t?`lit`:``}" aria-label="Oda planı">
        <div class="grid">
          ${r.map((e,t)=>k`
            <button class="pc ${e?`on`:``}" aria-pressed=${e?`true`:`false`} aria-label="Bilgisayar ${t+1} ${e?`açık`:`kapalı`}" @click=${()=>{X.buzz(10),X.setPc(t,!e)}}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/></svg>
              <span>${t+1}</span>
            </button>`)}
        </div>
        <div class="door ${n?`open`:``}"><i></i>${n?`Kapı açık`:`Kapı`}</div>
        <div class="tag"><i class="${t?`y`:``}"></i>${t?`Işık açık`:`Işık kapalı`}</div>
      </section>

      <div class="actions">
        <button class="btn" @click=${()=>X.setAllPcs(!0)}>Hepsi açık</button>
        <button class="btn" @click=${()=>X.setAllPcs(!1)}>Hepsi kapalı</button>
      </div>
      <p class="muted small">Bilgisayarlara dokunarak açık/kapalı işaretle. Kuzgun ya da kamera bağlanınca bu durum kendiliğinden gelecek.</p>

      <section class="card cam">
        <div class="cam-view" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 8a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 10l5-3v10l-5-3"/></svg></div>
        <div><strong>Oda kamerası</strong><p class="muted small">Yakında. Bağlanınca canlı görüntü burada olacak, bilgisayarların açık olup olmadığı da buradan anlaşılacak.</p></div>
      </section>
    `}static{this.styles=[Q,o`
    :host { display: grid; gap: 14px; padding-bottom: 24px; }
    .head { display: flex; justify-content: space-between; align-items: baseline; }
    h2 { margin: 0 2px; }
    .room { position: relative; border: 1.5px solid var(--cizgi-guclu); border-radius: 22px; padding: 22px 14px 44px; background: var(--yuzey); transition: background .4s, box-shadow .4s, border-color .4s; }
    .room.lit { background: radial-gradient(110% 80% at 50% 0%, color-mix(in srgb, var(--isik) 14%, var(--yuzey)), var(--yuzey)); border-color: color-mix(in srgb, var(--isik) 45%, var(--cizgi-guclu)); box-shadow: 0 0 40px color-mix(in srgb, var(--isik) 12%, transparent); }
    .grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
    .pc { display: grid; justify-items: center; gap: 2px; padding: 10px 0 8px; background: var(--yuzey-2); border: 1px solid var(--cizgi); border-radius: 12px; color: var(--soluk); min-height: 56px; transition: border-color .2s, color .2s, background .2s; }
    .pc svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
    .pc span { font-size: .75rem; font-variant-numeric: tabular-nums; }
    .pc.on { color: var(--tamam); border-color: color-mix(in srgb, var(--tamam) 55%, var(--cizgi)); background: color-mix(in srgb, var(--tamam) 10%, var(--yuzey-2)); }
    .pc.on svg rect { fill: color-mix(in srgb, var(--tamam) 30%, transparent); }
    .door { position: absolute; left: 50%; bottom: -1.5px; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; font-size: .8rem; color: var(--soluk); background: var(--gece); border: 1.5px solid var(--cizgi-guclu); border-radius: 12px 12px 0 0; border-bottom: none; padding: 6px 14px; }
    .door i { width: 8px; height: 8px; border-radius: 50%; background: var(--cizgi-guclu); }
    .door.open { color: var(--tamam); border-color: var(--tamam); }
    .door.open i { background: var(--tamam); box-shadow: 0 0 8px var(--tamam); }
    .tag { position: absolute; top: 8px; right: 14px; display: flex; align-items: center; gap: 6px; font-size: .75rem; color: var(--soluk); }
    .tag i { width: 7px; height: 7px; border-radius: 50%; background: var(--cizgi-guclu); }
    .tag i.y { background: var(--isik); box-shadow: 0 0 8px var(--isik); }
    .grid { margin-top: 10px; }
    .actions { display: flex; gap: 8px; }
    .small { font-size: .85rem; }
    .card { background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 20px; padding: 18px; display: flex; gap: 14px; align-items: center; }
    .cam-view { width: 64px; height: 64px; flex: none; border-radius: 14px; border: 1px dashed var(--cizgi-guclu); display: grid; place-items: center; }
    .cam-view svg { width: 28px; height: 28px; fill: none; stroke: var(--soluk); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  `]}};customElements.define(`oda-view`,ns);var rs=class extends Z{static{this.properties={showKey:{state:!0},draft:{state:!0},confirmNew:{state:!0},cmd:{state:!0}}}constructor(){super(),this.showKey=!1,this.draft=``,this.confirmNew=!1,this.cmd=``}secretsH(){return`// firmware/kapi_v11/secrets.h
#pragma once
const uint8_t CIHAZ_ANAHTARI[16] = { ${X.settings.keyHex.match(/../g)?.map(e=>`0x`+e).join(`, `)??``} };`}saveDraft(){let e=this.draft.trim().toLowerCase().replace(/[^0-9a-f]/g,``);if(e.length!==32)return X.toast(`Anahtar 32 karakter olmalı (0-9, a-f).`,`warn`);X.saveSettings({keyHex:e}),this.draft=``,X.toast(`Anahtar kaydedildi.`,`ok`)}async copy(e,t){try{await navigator.clipboard.writeText(e),X.toast(`${t} kopyalandı.`,`ok`)}catch{X.toast(`Kopyalanamadı; elle seç.`,`warn`)}}async sendCmd(){this.cmd.trim()&&X.session&&(await X.session.sendRaw(this.cmd.trim()),this.cmd=``)}render(){let e=X.settings,t=X.state,n=e.keyHex;return k`
      <h2>Ayarlar</h2>

      <section>
        <h3>Cihaz anahtarı</h3>
        <p class="muted">Kapıyı yalnızca bu anahtarı bilen telefon açabilir. Aynı anahtar Arduino'daki <code>secrets.h</code> dosyasında da olmalı.</p>
        ${n?k`<div class="key"><code>${this.showKey?n:n.slice(0,4)+`•`.repeat(24)+n.slice(-4)}</code>
              <button class="btn" @click=${()=>this.showKey=!this.showKey}>${this.showKey?`Gizle`:`Göster`}</button></div>
              <div class="row">
                <button class="btn" @click=${()=>this.copy(this.secretsH(),`secrets.h içeriği`)}>secrets.h içeriğini kopyala</button>
                ${this.confirmNew?k`<button class="btn danger" @click=${()=>{X.saveSettings({keyHex:oi()}),this.confirmNew=!1,this.showKey=!0}}>Evet, yeni anahtar üret</button>
                         <button class="btn" @click=${()=>this.confirmNew=!1}>Vazgeç</button>
                         <p class="muted small">Yeni anahtardan sonra Arduino'ya da yeniden yüklemen gerekir; eski telefonlar kapıyı açamaz.</p>`:k`<button class="btn" @click=${()=>this.confirmNew=!0}>Yeni anahtar üret</button>`}
              </div>`:k`<button class="btn primary" @click=${()=>{X.ensureKey(),this.showKey=!0}}>Anahtar üret</button>`}
        <div class="row">
          <input aria-label="Anahtarı yapıştır" placeholder="Başka telefondan anahtar yapıştır (32 karakter)" .value=${this.draft}
            @input=${e=>this.draft=e.target.value} />
          <button class="btn" ?disabled=${!this.draft} @click=${this.saveDraft}>Kaydet</button>
        </div>
      </section>

      <section>
        <h3>Titreşim</h3>
        <label class="toggle"><input type="checkbox" .checked=${e.haptics} @change=${e=>X.saveSettings({haptics:e.target.checked})} /> Dokununca titreşsin</label>
      </section>

      <section>
        <h3>Görünüm</h3>
        <div class="seg" role="group" aria-label="Tema">
          ${[`otomatik`,`koyu`,`acik`].map(e=>k`<button aria-pressed=${X.settings.theme===e} @click=${()=>X.saveSettings({theme:e})}>${{otomatik:`Otomatik`,koyu:`Koyu`,acik:`Açık`}[e]}</button>`)}
        </div>
        <label class="toggle"><input type="checkbox" .checked=${X.settings.bigText} @change=${e=>X.saveSettings({bigText:e.target.checked})} /> Büyük yazı</label>
      </section>

      <section>
        <h3>Sesle kapı</h3>
        <p class="muted small">Mikrofon “yusuf hoca geldi” dediğini duyunca kapı, ışık ve buzzer kendiliğinden çalışır. Onay istemez. Açmadan önce okulla konuş.</p>
        <label class="toggle"><input type="checkbox" .checked=${X.settings.welcome} @change=${e=>X.saveSettings({welcome:e.target.checked})} /> Sesle karşılamayı aç</label>
      </section>

${X.sim?k`      <section>
        <h3>Demo testleri</h3>
        <p class="muted">Sanal odada gerçek bir olayı taklit eder.</p>
        <div class="row">
          <button class="btn" @click=${()=>X.sim.simulateClap(2)}>Alkış</button>
          <button class="btn" @click=${()=>{let e=X.sim.quiz;X.sim.simulateKeypad(3,e.a*3+e.b)}}>Tuş takımı: doğru</button>
          <button class="btn" @click=${()=>{let e=X.sim.quiz;X.sim.simulateKeypad(3,e.a*3+e.b+1)}}>Tuş takımı: yanlış</button>
        </div>
      </section>`:``}

      <section>
        <h3>Bağlantı</h3>
        <p>${t?.connected?k`${X.session?.transport.label} · firmware ${t.version??`?`}${t.rttMs==null?``:k` · ${t.rttMs} ms`}`:`Bağlı değil`}</p>
        ${t?.legacy?k`<p class="warn">Eski firmware (v1.0): yalnız ışık çalışır. Kapı ve canlı durum için <code>firmware/kapi_v11</code> yüklenmeli.</p>`:``}
        <button class="btn" @click=${()=>X.disconnect()}>Bağlantıyı kes</button>
      </section>

      <details>
        <summary>Geliştirici konsolu</summary>
        <div class="console" role="log">
          ${X.raw.slice(-60).map(e=>k`<div class=${e.dir}>${e.dir===`in`?`←`:`→`} ${e.line}</div>`)}
        </div>
        <div class="row">
          <input aria-label="Ham komut" placeholder="#1 STATUS" .value=${this.cmd}
            @input=${e=>this.cmd=e.target.value}
            @keydown=${e=>e.key===`Enter`&&this.sendCmd()} />
          <button class="btn" ?disabled=${!t?.connected} @click=${this.sendCmd}>Gönder</button>
        </div>
      </details>

      <p class="muted small about">Fonksiyonlu Kapı 1.0 — Czal Software</p>
    `}static{this.styles=[Q,o`
    :host { padding-bottom: 24px; }
    section { padding: 18px; margin-bottom: 12px; background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 20px; display: grid; gap: 10px; }
    .key { display: flex; gap: 8px; align-items: center; }
    code { font-family: ui-monospace, monospace; font-size: .9em; background: var(--yuzey); padding: 6px 8px; border-radius: 6px; word-break: break-all; }
    .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    input:not([type]) { flex: 1; min-width: 200px; min-height: 44px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--cizgi); background: var(--yuzey); color: var(--metin); font: inherit; }
    .toggle { display: flex; gap: 10px; align-items: center; min-height: 40px; }
    .toggle input { width: 20px; height: 20px; accent-color: var(--metin); }
    .warn { color: var(--isik); }
    .small { font-size: .85rem; }
    .seg { display: flex; gap: 4px; background: var(--gece); border: 1px solid var(--cizgi); border-radius: 999px; padding: 3px; }
    .seg button { flex: 1; border: none; background: none; border-radius: 999px; min-height: 38px; color: var(--soluk); font-weight: 560; }
    .seg button[aria-pressed='true'] { background: var(--mercan); color: #1d0a08; font-weight: 650; }
    details { padding: 14px 18px; background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 20px; }
    .toggle { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; }
    .toggle input { appearance: none; width: 48px; height: 28px; border-radius: 999px; background: var(--cizgi-guclu); position: relative; flex: none; order: 2; transition: background .2s; cursor: pointer; }
    .toggle input::after { content: ''; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: var(--metin); transition: transform .2s; }
    .toggle input:checked { background: var(--mercan); }
    .toggle input:checked::after { transform: translateX(20px); background: #1d0a08; }
    summary { cursor: pointer; color: var(--soluk); }
    .console { margin: 10px 0; max-height: 220px; overflow: auto; background: #090c10; border-radius: 8px; padding: 10px; font: 12px/1.6 ui-monospace, monospace; }
    .console .in { color: #9fd6b0; } .console .out { color: #a9b8ff; }
    .about { margin-top: 18px; }
  `]}};customElements.define(`ayarlar-view`,rs);var is=at`<path d="M22.500 9 18 10.600C17 12.800 15 15 12 17l-9.500 4L6 14.500C7 10 9.500 6 13.500 5.200 16.500 4.800 19 6.500 20.200 8z"/><circle cx="16.200" cy="8.300" r=".9" fill="var(--gece)" stroke="none"/>`,as=(e=``)=>k`<svg class="kus ${e}" viewBox="0 0 24 24" aria-hidden="true">${is}</svg>`,os=[[`kontrol`,`Kontrol`,`M3 10 12 3l9 7v10H3zM9 20v-6h6v6`],[`oda`,`Oda`,`M3 4h18v16H3zM3 14h7M14 20v-6`],[`otomasyon`,`Otomasyon`,`M13 3 4 14h7l-1 7 9-11h-7z`],[`defter`,`Geçmiş`,`M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z`],[`ayarlar`,`Ayarlar`,`M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2`]],ss=class extends Z{static{this.properties={tab:{state:!0},devices:{state:!0},scanning:{state:!0},busy:{state:!0}}}constructor(){super(),this.native=V.isNativePlatform(),this.tab=`kontrol`,this.devices=[],this.scanning=!1,this.busy=!1}async go(e,t){this.busy=!0;try{await X.connect(e,t),this.tab=`kontrol`}catch{}finally{this.busy=!1}}async scan(){this.scanning=!0;try{let{scanDevices:e}=await J(async()=>{let{scanDevices:e}=await import(`./android-spp-DT6jNPKW.js`);return{scanDevices:e}},[],import.meta.url);this.devices=await e(),this.devices.length||X.toast(`Cihaz bulunamadı. HC-05 açık ve yakında mı?`,`warn`)}catch(e){X.toast(`Tarama olmadı: ${e?.message??e}`,`warn`)}finally{this.scanning=!1}}connectScreen(){let e=X.settings.lastBt;return k`
      <main class="connect">
        <div class="brand">
          ${as(`buyuk`)}
          <h1>Robotik Odası</h1>
          <p class="muted">Bağlanmak için bir yol seç.</p>
        </div>

        <div class="options">
          ${this.native?k`
            <section class="opt">
              <h3>Bluetooth</h3>
              
              ${e?k`<button class="btn primary" ?disabled=${this.busy} @click=${()=>this.go(`android-spp`,e)}>${e.name} cihazına bağlan</button>`:``}
              <button class="btn" ?disabled=${this.scanning} @click=${this.scan}>${this.scanning?`Aranıyor…`:`Cihazları ara`}</button>
              ${this.devices.map(e=>k`<button class="dev" ?disabled=${this.busy} @click=${()=>this.go(`android-spp`,e)}><strong>${e.name}</strong><span class="muted">${e.address}</span></button>`)}
            </section>`:``}
          ${!this.native&&di()?k`
            <section class="opt">
              <h3>Bilgisayardan</h3>
              <p class="muted">USB kablo veya bilgisayarla eşleşmiş Bluetooth.</p>
              <button class="btn primary" ?disabled=${this.busy} @click=${()=>this.go(`web-serial`)}>Port seç</button>
            </section>`:``}
          <section class="opt">
            <h3>Demo</h3>
            <p class="muted">Donanım olmadan dene.</p>
            <button class="btn" ?disabled=${this.busy} @click=${()=>this.go(`sim`)}>Demo odayı aç</button>
          </section>
        </div>
      </main>`}status(){let e=X.state,t=X.session?.transport.kind,n=e.connecting?`Bağlanıyor`:e.connected?t===`sim`?`Demo oda`:`Bağlı`:`Bağlantı yok`;return k`<span class="status ${e.connected?`on`:e.connecting?`wait`:`off`}"><i></i>${n}</span>`}view(){switch(this.tab){case`kontrol`:return k`<kontrol-view></kontrol-view>`;case`oda`:return k`<oda-view></oda-view>`;case`otomasyon`:return k`<otomasyon-view></otomasyon-view>`;case`defter`:return k`<defter-view></defter-view>`;case`ayarlar`:return k`<ayarlar-view></ayarlar-view>`}}render(){let e=k`<div class="toasts" role="status">${X.toasts.map(e=>k`<div class="toast ${e.tone}">${e.text}</div>`)}</div>`;return X.session?k`
      <header>
        <div class="marka">${as()}<div><strong>Robotik Odası</strong><small>Kuzgun</small></div></div>
        ${this.status()}
      </header>
      <nav aria-label="Bölümler">
        ${os.map(([e,t,n])=>k`
          <button aria-current=${this.tab===e?`page`:`false`} @click=${()=>this.tab=e}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d=${n}/></svg>${t}
          </button>`)}
      </nav>
      <main>${this.view()}</main>
      ${e}
    `:k`${this.connectScreen()}${e}`}static{this.styles=[Q,o`
    :host { display: flex; flex-direction: column; min-height: 100dvh; max-width: 640px; margin: 0 auto; }
    header { display: flex; justify-content: space-between; align-items: center; padding: calc(16px + env(safe-area-inset-top)) 18px 12px; }
    .marka { display: flex; align-items: center; gap: 10px; }
    .marka div { display: grid; line-height: 1.1; }
    .marka strong { font-size: 1.08rem; letter-spacing: -.01em; }
    .marka small { color: var(--mercan); font-size: .74rem; font-weight: 600; letter-spacing: .04em; }
    .kus { width: 30px; height: 30px; fill: var(--mercan); stroke: var(--mercan); stroke-width: 1; stroke-linejoin: round; flex: none; }
    .kus.buyuk { width: 56px; height: 56px; margin-bottom: 14px; filter: drop-shadow(0 0 18px color-mix(in srgb, var(--mercan) 45%, transparent)); }
    .status { display: inline-flex; gap: 8px; align-items: center; font-size: .86rem; color: var(--soluk); background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 999px; padding: 6px 12px; }
    .status i { width: 8px; height: 8px; border-radius: 50%; background: var(--alarm); }
    .status.on i { background: var(--tamam); box-shadow: 0 0 8px var(--tamam); }
    .status.wait i { background: var(--isik); animation: nabiz 1s infinite alternate; }
    @keyframes nabiz { to { opacity: .3; } }
    main { flex: 1; padding: 14px 18px 40px; }
    nav { display: flex; gap: 4px; margin: 0 18px; padding: 4px; background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 999px; }
    nav button { flex: 1; background: none; border: none; display: flex; justify-content: center; align-items: center; gap: 7px; font-size: .92rem; font-weight: 560; padding: 0 10px; color: var(--soluk); min-height: 42px; border-radius: 999px; transition: background .2s, color .2s; }
    nav button:hover { color: var(--metin); }
    nav button[aria-current='page'] { color: #1d0a08; background: var(--mercan); font-weight: 650; }
    nav button { min-width: 0; padding: 0 4px; gap: 5px; font-size: .84rem; }
    @media (max-width: 460px) { nav svg { display: none; } nav button { font-size: 13px; padding: 0 2px; } }
    nav svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linejoin: round; stroke-linecap: round; }
    .connect { padding: calc(48px + env(safe-area-inset-top)) 20px 40px; display: grid; gap: 32px; align-content: start; }
        .brand h1 { font-size: clamp(2rem, 8vw, 2.8rem); line-height: 1.05; letter-spacing: -0.025em; margin: 0 0 6px; font-weight: 700; }
    .options { display: grid; gap: 14px; }
    .opt { background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 18px; padding: 18px; display: grid; gap: 10px; }
    .dev { display: flex; justify-content: space-between; align-items: center; text-align: left; background: var(--yuzey-2); border: 1px solid var(--cizgi); border-radius: 10px; padding: 12px; min-height: 52px; }
    .toasts { position: fixed; left: 0; right: 0; bottom: calc(96px + env(safe-area-inset-bottom)); display: grid; justify-items: center; gap: 6px; pointer-events: none; padding: 0 16px; }
    .toast { background: var(--metin); color: var(--gece); padding: 10px 14px; border-radius: 10px; font-weight: 560; max-width: 520px; animation: gel .25s ease-out; }
    .toast.warn { background: #ffd9d9; color: #3b0d0e; }
    .toast.ok { background: #d6f5e3; color: #0d2b1a; }
    @keyframes gel { from { transform: translateY(8px); opacity: 0; } }
  `]}};if(customElements.define(`kapi-app`,ss),/^https?:$/.test(location.protocol)&&!window.Capacitor?.isNativePlatform?.()){let e=document.createElement(`link`);e.rel=`manifest`,e.href=`manifest.webmanifest`,document.head.appendChild(e),`serviceWorker`in navigator&&navigator.serviceWorker.register(`sw.js`).catch(()=>{})}export{U as n,H as r,J as t};