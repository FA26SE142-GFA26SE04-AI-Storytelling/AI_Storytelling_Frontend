// Started by StoryHistoryApiTests with TALE_HISTORY_EDGE=1 and TALE_HISTORY_WORKSPACE set.
// Only test data crosses the pipe. Authenticated HTTP calls run inside the isolated ASP.NET test host.
import {build} from 'vite';
import {chromium} from 'playwright';
import fs from 'node:fs';
import readline from 'node:readline';
const input=readline.createInterface({input:process.stdin})[Symbol.asyncIterator]();
const root=process.cwd().replaceAll('\\','/');
const modules={
  'history-demo':"import {createRoot} from 'react-dom/client';import History from '@/app/features/review/StoryHistory';import Panel from '@/app/features/staff/PublicStoryReviewPanel';const id=Number(location.pathname.slice(1));createRoot(document.querySelector('#app')).render(id===72?<Panel id={72} onDecision={()=>{}}/>:<History actor={id<20?'parent':'creator'} storyId={id}/>);",
  './authService':"export const authService={authenticatedFetch:(url,init)=>fetch(url,init)}",
  '@/app/context/AuthContext':"export const useAuth=()=>({user:{id:3,role:'Moderator'}})"
};
const plugin={name:'edge',enforce:'pre',resolveId(id){if(id.endsWith('/context/AuthContext'))id='@/app/context/AuthContext';if(id.endsWith('history-demo'))id='history-demo';if(Object.hasOwn(modules,id))return root+'/bridge'+Object.keys(modules).indexOf(id)+'.tsx'},load(id){if(id.startsWith(root+'/bridge'))return Object.values(modules)[+id.at(-5)]}};
const log=s=>console.log('CHECK '+s);
const [{output}]=await build({configFile:false,envFile:false,plugins:[plugin],resolve:{alias:{'@':root}},build:{lib:{entry:'history-demo',name:'Demo',formats:['iife']},write:false,minify:false},define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_API_URL':'"http://localhost/api/v1"'},logLevel:'silent'});
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
for(const id of [11,12,21,22,72]){
 const p=await browser.newPage({viewport:{width:id%2?390:1250,height:810}});p.setDefaultTimeout(4500);p.on('pageerror',e=>log(e.message.slice(0,120)));
 await p.route('**/*',async route=>{
 const u=new URL(route.request().url());
 if(u.host!=='localhost')return route.abort();
 if(u.pathname==='/'+id)return route.fulfill({contentType:'text/html',body:'<html data-theme="'+(id%2?'dark':'light')+'"><body><div id="app"></div></body></html>'});
 if(!u.pathname.startsWith('/api/v1/'))return route.abort();
 console.log('REQ '+u.pathname+u.search);
 const {status,body}=JSON.parse((await input.next()).value);
 log(u.pathname+' '+status);
 return route.fulfill({status,body,contentType:'application/json'});
 });
 await p.goto('http://localhost/'+id);
 await p.addStyleTag({content:fs.readFileSync('app/styles/tokens.css','utf8')+output.filter(o=>o.fileName.endsWith('.css')).map(o=>o.source).join('')});
 await p.addScriptTag({content:output.find(o=>o.type==='chunk').code});
 if(id===72){
 await p.getByRole('button',{name:'So với bản trước'}).click();
 await p.locator('.vh-compare h3').filter({hasText:'bản 2'}).waitFor();
 await p.getByRole('button',{name:'So với bản công khai'}).click();
 }else{
 await p.getByText('Lịch sử và so sánh').click();await p.locator('.vh-block').first().waitFor();
 await p.locator('select').nth(1).selectOption(String(id*10+1));
 }
 await p.locator('.vh-compare h3').filter({hasText:'bản 1'}).waitFor();
 await p.getByText('Xem song song',{exact:true}).click();
 await p.locator('.vh-pair del').filter({hasText:'vui'}).first().waitFor();
 await p.locator('.vh-pair ins').filter({hasText:'buồn'}).first().waitFor();
 const text=await p.locator('.vh-compare').innerText();
 for(const key of ['Câu đố','Từ vựng','Tương tác nghe','tranh','âm thanh'])if(!text.includes(key))throw Error('Missing '+key);
 await p.getByText('Chỉ hiện thay đổi').click();
 await p.locator('.vh-compare').getByText('Bé chào mẹ.',{exact:true}).waitFor();
 if(id!==72){await p.locator('select').first().selectOption(String(id*10+1));await p.locator('.vh-preview').waitFor();}
 log('PASS '+id);await p.close();
}
} catch(e){log(e.message.slice(0,220));throw e}finally{await browser.close();process.stdin.destroy()}
