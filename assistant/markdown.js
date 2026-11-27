export const routes = new Set(['#home','#about','#experience','#innox','#isyf','#contact']);
// Small Markdown subset. Build DOM nodes; never interpret HTML or remote images.
export function markdown(text, container) {
  container.replaceChildren(); let code=false, pre;
  for(const line of text.split('\n')) {
    if(line.startsWith('```')){code=!code;if(code){pre=document.createElement('pre');container.append(pre);}continue;}
    if(code){pre.append(document.createTextNode(line+'\n'));continue;}
    const tag=/^#{1,3} /.test(line)?'h4':/^[-*] /.test(line)?'li':'p';
    const node=document.createElement(tag); const value=line.replace(/^(#{1,3}|[-*]) /,'');
    const pattern=/(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\))/g;let start=0;
    for(const match of value.matchAll(pattern)){
      node.append(document.createTextNode(value.slice(start,match.index)));
      let item;
      if(match[2]){item=document.createElement('strong');item.textContent=match[2];}
      else if(match[3]){item=document.createElement('code');item.textContent=match[3];}
      else if(routes.has(match[5])){item=document.createElement('a');item.href=match[5];item.textContent=match[4];}
      else{item=document.createTextNode(match[4]+'（该链接未在导航白名单中）');}
      node.append(item);start=match.index+match[0].length;
    }
    node.append(document.createTextNode(value.slice(start)));container.append(node);
  }
}
