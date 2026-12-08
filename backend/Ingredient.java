
// Ingredient.java
// Ito ang klase na kumakatawan sa isang row ng table na "ingredients".
// Nandito rin ang INPUT VALIDATION (bawal walang name, quantity >= 0, atbp.).
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Map;

public class Ingredient {
    public int id;
    public String name;
    public String imageUrl;
    public BigDecimal quantity;
    public String unit;
    public int minStock;
    public String expirationDate; // "YYYY-MM-DD" o null kung wala
    public String createdAt;
    public String updatedAt;

    /**
     * Gumagawa ng Ingredient mula sa ipinadala ng frontend (in) at sinusuri ito.
     * - base = null -> bagong ingredient (add)
     * - base = dati -> update: ang hindi ipinadala ay kukunin sa dating datos
     * Kapag may mali, mag-throw ng IllegalArgumentException; ang message ang
     * lalabas sa toast.
     */
    public static Ingredient fromInput(Map<String, String> in, Ingredient base) {
        Ingredient item = new Ingredient();

        // Name: bawal walang laman
        String name = pick(in, "name", base == null ? "" : base.name);
        name = name == null ? "" : name.trim();
        if (name.isEmpty()) {
            throw new IllegalArgumentException("Name is required.");
        }
        if (name.length() > 100) {
            throw new IllegalArgumentException("Name is too long (max 100 characters).");
        }
        item.name = name;

        // Quantity: dapat number at >= 0
        String quantityText = pick(in, "quantity", base == null ? null : base.quantity.toPlainString());
        BigDecimal quantity = parseNumber(quantityText, "Quantity must be a number that is 0 or higher.");
        if (quantity.signum() < 0) {
            throw new IllegalArgumentException("Quantity must be a number that is 0 or higher.");
        }
        if (quantity.compareTo(new BigDecimal("99999999.99")) > 0) {
            throw new IllegalArgumentException("Quantity is too large.");
        }
        item.quantity = quantity.setScale(2, RoundingMode.HALF_UP);

        // Unit: kung walang nilagay, "pcs"
        String unit = pick(in, "unit", base == null ? "" : base.unit);
        unit = unit == null ? "" : unit.trim();
        if (unit.isEmpty()) {
            unit = "pcs";
        }
        if (unit.length() > 20) {
            throw new IllegalArgumentException("Unit is too long (max 20 characters).");
        }
        item.unit = unit;

        // Min stock: ang threshold. Dapat buong number na >= 0. Default 1.
        String minText = pick(in, "min_stock", base == null ? "1" : String.valueOf(base.minStock));
        BigDecimal min = parseNumber(minText, "Min stock must be a whole number that is 0 or higher.");
        if (min.signum() < 0 || min.stripTrailingZeros().scale() > 0) {
            throw new IllegalArgumentException("Min stock must be a whole number that is 0 or higher.");
        }
        try {
            if (min.compareTo(new BigDecimal("99999999")) > 0) {
                throw new IllegalArgumentException("Min stock is too large.");
            }
            item.minStock = min.intValueExact();
        } catch (ArithmeticException e) {
            throw new IllegalArgumentException("Min stock is too large.");
        }

        // Expiration date: optional. Kung meron, dapat YYYY-MM-DD (hal. 2026-12-31)
        String expiry = pick(in, "expiration_date", base == null ? null : base.expirationDate);
        expiry = expiry == null ? "" : expiry.trim();
        if (expiry.isEmpty()) {
            item.expirationDate = null;
        } else {
            try {
                if (!LocalDate.parse(expiry).toString().equals(expiry)) {
                    throw new DateTimeParseException("hindi tugma", expiry, 0);
                }
            } catch (DateTimeParseException e) {
                throw new IllegalArgumentException("Expiration date must be in YYYY-MM-DD format.");
            }
            item.expirationDate = expiry;
        }

        // Image URL: optional (pangalan ng file o link ng picture)
        String image = pick(in, "image_url", base == null ? "" : base.imageUrl);
        image = image == null ? "" : image.trim();
        if (image.length() > 255) {
            throw new IllegalArgumentException("Image URL is too long (max 255 characters).");
        }
        item.imageUrl = image;

        return item;
    }

    // Kunin ang value ng key; kung hindi ipinadala, gamitin ang default
    private static String pick(Map<String, String> in, String key, String fallback) {
        return in.containsKey(key) ? in.get(key) : fallback;
    }

    // Gawing number ang text; kung hindi number, mag-throw ng error
    private static BigDecimal parseNumber(String text, String errorMessage) {
        if (text == null || text.trim().isEmpty()) {
            throw new IllegalArgumentException(errorMessage);
        }
        try {
            return new BigDecimal(text.trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(errorMessage);
        }
    }

    // Gawing JSON ang ingredient (kapareho ng hugis na inaasahan ng effect.js)
    public String toJson() {
        return "{\"id\":" + id
                + ",\"name\":" + Json.str(name)
                + ",\"image_url\":" + Json.str(imageUrl)
                + ",\"quantity\":" + Json.num(quantity)
                + ",\"unit\":" + Json.str(unit)
                + ",\"min_stock\":" + minStock
                + ",\"expiration_date\":" + Json.str(expirationDate)
                + ",\"created_at\":" + Json.str(createdAt)
                + ",\"updated_at\":" + Json.str(updatedAt) + "}";
    }
}