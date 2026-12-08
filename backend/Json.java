
// Json.java
// Maliit na helper para gumawa ng JSON na walang external library.
import java.math.BigDecimal;

public class Json {

    // Gawing ligtas ang text para sa loob ng JSON string (hal. may " o \ o bagong
    // linya)
    public static String esc(String text) {
        if (text == null)
            return "";
        StringBuilder sb = new StringBuilder();
        for (char c : text.toCharArray()) {
            switch (c) {
                case '\\':
                    sb.append("\\\\");
                    break;
                case '"':
                    sb.append("\\\"");
                    break;
                case '\n':
                    sb.append("\\n");
                    break;
                case '\r':
                    break;
                case '\t':
                    sb.append(' ');
                    break;
                default:
                    if (c < 0x20)
                        sb.append(' ');
                    else
                        sb.append(c);
            }
        }
        return sb.toString();
    }

    // Text -> "text" na may quotes. Kapag null, ibabalik ang null (JSON null).
    public static String str(String text) {
        return text == null ? "null" : "\"" + esc(text) + "\"";
    }

    // 2.00 -> 2, 1.50 -> 1.5 (para malinis ang numero)
    public static String num(BigDecimal number) {
        BigDecimal clean = number.stripTrailingZeros();
        if (clean.scale() < 0)
            clean = clean.setScale(0);
        return clean.toPlainString();
    }

    // Ang laging hugis ng sagot sa frontend: { success, message, data }
    public static String response(boolean success, String message, String dataJson) {
        return "{\"success\":" + success + ",\"message\":" + str(message) + ",\"data\":" + dataJson + "}";
    }
}