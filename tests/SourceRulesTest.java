import com.mh.amirishamel.A2;
import com.mh.amirishamel.Core;
import com.mh.amirishamel.Extractor;
import java.lang.reflect.Method;
public class SourceRulesTest {
 public static void main(String[] args) throws Exception {
  if(A2.CACHE_MS!=5L*24*3600*1000) throw new AssertionError("Cache must be five days");
  if(A2.isPackage("drama")||A2.isPackage("sham")||A2.isServer("mycima")) throw new AssertionError("Unavailable sources exposed");
  Method absolute=Extractor.class.getDeclaredMethod("absolute",String.class,String.class); absolute.setAccessible(true);
  eq(absolute.invoke(null,"https://e.test/season/watch.html","../film.mp4"),"https://e.test/film.mp4");
  eq(absolute.invoke(null,"https://e.test:8443/watch.html","/film.mp4"),"https://e.test:8443/film.mp4");
  eq(absolute.invoke(null,"https://e.test/watch.html","//cdn.test/film.mp4"),"https://cdn.test/film.mp4");
  Method clean=Extractor.class.getDeclaredMethod("cleanUrl",String.class);clean.setAccessible(true);
  eq(clean.invoke(null,"https://e.test/a.mp4?t=1&amp;b=2"),"https://e.test/a.mp4?t=1&b=2");
  eq(Core.APP_VERSION,"1.2.5");
  System.out.println("PASS five-day cache, hidden sources, relative URLs, preserved port, HTML URL decoding, version");
 }
 static void eq(Object got,Object expected){if(!expected.equals(got))throw new AssertionError(got+" != "+expected);}
}
