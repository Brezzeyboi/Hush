package app.hush.player.community;

import android.net.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

/** Optional LAN-only queue. No user audio is served. */
final class Jam implements AutoCloseable {
    private final Main owner;
    private final String secret=UUID.randomUUID().toString().replace("-","");
    private final Map<String,Long> guests=new HashMap<>(),lastAdd=new HashMap<>();
    private final ThreadPoolExecutor workers=new ThreadPoolExecutor(3,3,0,TimeUnit.SECONDS,new ArrayBlockingQueue<>(8));
    private final ServerSocket server;
    final String link;
    private final String authority;
    private volatile String state="{}";
    private final long expires=System.nanoTime()+TimeUnit.HOURS.toNanos(2);

    Jam(Main app) throws IOException {
        owner=app;
        ConnectivityManager cm=app.getSystemService(ConnectivityManager.class);
        Network network=cm.getActiveNetwork();
        NetworkCapabilities caps=cm.getNetworkCapabilities(network);
        LinkProperties props=cm.getLinkProperties(network);
        if(caps==null||!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)||props==null)throw new IOException();
        InetAddress ip=null;
        for(LinkAddress address:props.getLinkAddresses()){
            InetAddress candidate=address.getAddress();
            if(candidate instanceof Inet4Address && candidate.isSiteLocalAddress()){ip=candidate;break;}
        }
        if(ip==null)throw new IOException();
        server=new ServerSocket(0,8,ip);
        server.setSoTimeout(1500);
        authority=ip.getHostAddress()+":"+server.getLocalPort();
        link="http://"+authority+"/#"+secret;
        new Thread(this::listen,"Hush Jam").start();
    }
    boolean open(){return !server.isClosed() && System.nanoTime()<expires;}
    synchronized int publish(String update){
        if(!open())return -1;
        if(update!=null&&update.length()<64000)state=update;
        prune();
        return guests.size();
    }
    private void prune(){
        long now=System.nanoTime();
        guests.values().removeIf(time->now-time>TimeUnit.SECONDS.toNanos(12));
        lastAdd.values().removeIf(time->now-time>TimeUnit.SECONDS.toNanos(3));
    }
    private synchronized boolean register(String guest,boolean adding){
        prune();
        if(guests.size()>=12&&!guests.containsKey(guest))return false;
        guests.put(guest,System.nanoTime());
        if(adding)return lastAdd.putIfAbsent(guest,System.nanoTime())==null;
        return true;
    }
    private void listen(){
        try{
            while(open()){
                try{
                    Socket socket=server.accept();
                    try{workers.execute(()->serve(socket));}
                    catch(RejectedExecutionException full){socket.close();}
                }catch(SocketTimeoutException ignored){}
            }
        }catch(IOException ignored){}finally{close();}
    }
    private void serve(Socket socket){
        try(Socket client=socket){
            client.setSoTimeout(2400);
            InputStream in=new BufferedInputStream(client.getInputStream());
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(4);
            int tail=0;
            while(tail!=0x0d0a0d0a){
                int next=in.read();
                if(next<0||bytes.size()>=8192||System.nanoTime()>deadline)return;
                tail=(tail<<8)|next;bytes.write(next);
            }
            String[] lines=bytes.toString("ISO-8859-1").split("\r\n");
            String[] request=lines[0].split(" ");
            if(request.length!=3)return;
            Map<String,String> headers=new HashMap<>();
            for(int i=1;i<lines.length;i++){
                int colon=lines[i].indexOf(':');if(colon<=0)return;
                String key=lines[i].substring(0,colon).trim().toLowerCase(Locale.ROOT);
                if(headers.put(key,lines[i].substring(colon+1).trim())!=null)return;
            }
            if(!authority.equals(headers.get("host"))||!open())return;
            if(headers.containsKey("origin")&&!("http://"+authority).equals(headers.get("origin")))return;
            boolean get="GET".equals(request[0]);
            String path=request[1].replaceFirst("[?]v=[0-9]+$","");
            String guest=client.getInetAddress().getHostAddress();
            if(get&&(path.equals("/")||path.matches("/[a-zA-Z0-9_-]+[.](js|css|json|ttf|png|txt|webmanifest)"))){
                String file=path.equals("/")?"index.html":path.substring(1);
                try(InputStream data=owner.getAssets().open(file)){
                    bytes.reset();byte[] buf=new byte[8192];int n;
                    while((n=data.read(buf))!=-1)bytes.write(buf,0,n);
                    respond(client,200,Main.mime(file),bytes.toByteArray());
                }
                return;
            }
            int status=403;String body="{}";
            if(secret.equals(headers.get("x-hush-room"))){
                if(get && path.equals("/state")){
                    status=register(guest,false)?200:429;
                    if(status==200)body=state;
                }else if("POST".equals(request[0])&&path.matches("/add/[a-zA-Z0-9_-]{1,40}")){
                    status=register(guest,true)?200:429;
                    if(status==200)owner.runOnUiThread(()->{
                        if(open()&&Main.current==owner)Main.js("window.jamAdd('"+path.substring(5)+"')");
                    });
                }
            }
            respond(client,status,"application/json",body.getBytes(StandardCharsets.UTF_8));
        }catch(IOException ignored){}
    }
    private void respond(Socket socket,int status,String mime,byte[] data)throws IOException{
        String headers="HTTP/1.1 "+status+" Response\r\nContent-Type: "+mime+"\r\nContent-Length: "+data.length+
          "\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\n"+
          "Content-Security-Policy: default-src 'self'; object-src 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; "+
          "img-src 'self' data: https://*.saavncdn.com https://*.jiosaavn.com; connect-src 'self' blob: https://*.saavncdn.com https://saavn.sumit.co https://lrclib.net; media-src blob: https://*.saavncdn.com; base-uri 'none'\r\nConnection: close\r\n\r\n";
        OutputStream output=socket.getOutputStream();
        output.write(headers.getBytes(StandardCharsets.US_ASCII));output.write(data);output.flush();
    }
    @Override public void close(){
        try{server.close();}catch(IOException ignored){}
        workers.shutdownNow();
    }
}
