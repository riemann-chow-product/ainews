// No interception or caching. Only respond to an explicit click on an AINEWS alert.
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const base=new URL('./',self.location.href);
  const target=new URL(event.notification.data?.link||base,base);
  if(target.origin===base.origin&&target.pathname.startsWith(base.pathname)){
    event.waitUntil(self.clients.openWindow(target.href));
  }
});
