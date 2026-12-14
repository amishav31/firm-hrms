// Desktop shell: opens the company HRMS server in a native window.
const {app,BrowserWindow}=require('electron');
app.whenReady().then(()=>{const w=new BrowserWindow({width:1200,height:800,title:'Orion HRMS'});
w.setMenuBarVisibility(false);w.loadURL(process.env.HRMS_URL||'http://localhost:3000')});
app.on('window-all-closed',()=>app.quit());
