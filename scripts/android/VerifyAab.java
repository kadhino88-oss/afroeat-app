import java.util.*;
import java.util.jar.*;
import java.io.*;
import java.security.*;
import java.security.cert.*;
import java.util.HexFormat;
public class VerifyAab {
  public static void main(String[] args) throws Exception {
    if (args.length != 2 || !args[1].matches("[0-9a-f]{64}")) throw new IllegalArgumentException("Need AAB and independently trusted certificate SHA256");
    int count=0; Set<String> certs=new TreeSet<>();
    try (JarFile jar=new JarFile(args[0],true)) {
      Set<String> names=new HashSet<>();
      for (JarEntry e:Collections.list(jar.entries())) {
        if (!names.add(e.getName())) throw new SecurityException("Duplicate entry");
        if(e.isDirectory()) continue;
        try(InputStream in=jar.getInputStream(e)){ in.transferTo(OutputStream.nullOutputStream()); }
        if(e.getName().toUpperCase(Locale.ROOT).matches("META-INF/(MANIFEST\\.MF|[^/]+\\.(SF|RSA|DSA|EC)|SIG-[^/]+)")) continue;
        if(e.getCodeSigners()==null || e.getCodeSigners().length!=1) throw new SecurityException("Unsigned/ambiguous payload: "+e.getName());
        var c=e.getCodeSigners()[0].getSignerCertPath().getCertificates().get(0);
        String digest=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(c.getEncoded()));
        if(!digest.equals(args[1])) throw new SecurityException("Unexpected signer");
        certs.add(digest);count++;
      }
    }
    if(count==0 || certs.size()!=1) throw new SecurityException("No signed payload");
    System.out.println("PASS: cryptographic AAB signature verified for "+count+" payload entries; certificate SHA256 "+certs.iterator().next());
  }
}
