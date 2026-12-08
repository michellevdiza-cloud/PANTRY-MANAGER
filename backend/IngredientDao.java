
// IngredientDao.java
// DAO = Data Access Object. Dito LANG nakasulat ang lahat ng SQL at JDBC.
// Gumagamit ng PreparedStatement (may ? na placeholder) kaya ligtas sa SQL injection.
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Date;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class IngredientDao {

    // Kukunin sa environment variable (Render). Kung wala, pang-XAMPP ang
    // gagamitin.
    private static final String URL = getEnv("DATABASE_URL",
            "jdbc:mysql://127.0.0.1:3306/pantry_db?sslMode=DISABLED&allowPublicKeyRetrieval=true&characterEncoding=UTF-8");
    private static final String USER = getEnv("DB_USER", "root");
    private static final String PASSWORD = getEnv("DB_PASSWORD", "");

    // Helper: kapag null o walang laman ang variable, ibabalik ang default
    private static String getEnv(String key, String defaultValue) {
        String value = System.getenv(key);
        return (value == null || value.trim().isEmpty()) ? defaultValue : value;
    }

    // Mga column na pinapayagang pang-sort (hindi puwedeng ilagay sa ? kaya may
    // listahan tayo)
    private static final List<String> ALLOWED_SORT = Arrays.asList("expiration_date", "name", "quantity", "created_at");

    // Gumagawa ng bagong koneksyon sa MySQL
    protected Connection connect() throws SQLException {
        return DriverManager.getConnection(URL, USER, PASSWORD);
    }

    // Sinusubukan ang koneksyon pagbukas ng server. Ibinabalik ang null kung okay,
    // o ang error message.
    public String testConnection() {
        try (Connection connection = connect()) {
            if (connection.isValid(2)) {
                return null;
            }
        } catch (SQLException e) {
            System.out.println("[DB ERROR] " + e.getMessage()); // sa logs lang
        }
        return "Hindi makakonekta sa database.";
    }

    // ----- LIST: kunin lahat, may search at sort -----
    public List<Ingredient> list(String search, String sort, String order) throws SQLException {
        String column = ALLOWED_SORT.contains(sort) ? sort : "created_at";
        String defaultOrder = column.equals("created_at") ? "DESC" : "ASC";
        String direction = (order == null || order.trim().isEmpty())
                ? defaultOrder
                : (order.equalsIgnoreCase("desc") ? "DESC" : "ASC");

        StringBuilder sql = new StringBuilder("SELECT * FROM ingredients WHERE 1=1");
        boolean hasSearch = search != null && !search.trim().isEmpty();
        if (hasSearch) {
            sql.append(" AND name LIKE ?");
        }

        String orderBy = column + " " + direction;
        // Sa expiration_date, ilagay sa dulo ang mga walang petsa
        if (column.equals("expiration_date")) {
            orderBy = "expiration_date IS NULL, " + orderBy;
        }
        sql.append(" ORDER BY ").append(orderBy);

        List<Ingredient> result = new ArrayList<>();
        try (Connection connection = connect();
                PreparedStatement statement = connection.prepareStatement(sql.toString())) {
            if (hasSearch) {
                statement.setString(1, "%" + search.trim() + "%");
            }
            try (ResultSet rows = statement.executeQuery()) {
                while (rows.next()) {
                    result.add(fromRow(rows));
                }
            }
        }
        return result;
    }

    // ----- FIND: kunin ang isa gamit ang id (null kung wala) -----
    public Ingredient find(int id) throws SQLException {
        try (Connection connection = connect();
                PreparedStatement statement = connection.prepareStatement("SELECT * FROM ingredients WHERE id = ?")) {
            statement.setInt(1, id);
            try (ResultSet rows = statement.executeQuery()) {
                return rows.next() ? fromRow(rows) : null;
            }
        }
    }

    // ----- ADD: magdagdag, ibabalik ang bagong row (kasama ang bagong id) -----
    public Ingredient add(Ingredient item) throws SQLException {
        String sql = "INSERT INTO ingredients (name, image_url, quantity, unit, min_stock, expiration_date) "
                + "VALUES (?, ?, ?, ?, ?, ?)";
        int newId;
        try (Connection connection = connect();
                PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            fillStatement(statement, item);
            statement.executeUpdate();
            try (ResultSet keys = statement.getGeneratedKeys()) {
                keys.next();
                newId = keys.getInt(1);
            }
        }
        return find(newId);
    }

    // ----- UPDATE: i-save ang bagong datos ng existing na ingredient -----
    public Ingredient update(Ingredient item) throws SQLException {
        String sql = "UPDATE ingredients SET name = ?, image_url = ?, quantity = ?, unit = ?, "
                + "min_stock = ?, expiration_date = ? WHERE id = ?";
        try (Connection connection = connect();
                PreparedStatement statement = connection.prepareStatement(sql)) {
            fillStatement(statement, item);
            statement.setInt(7, item.id);
            statement.executeUpdate();
        }
        return find(item.id);
    }

    // ----- DELETE: ibabalik ang true kung may nabura -----
    public boolean delete(int id) throws SQLException {
        try (Connection connection = connect();
                PreparedStatement statement = connection.prepareStatement("DELETE FROM ingredients WHERE id = ?")) {
            statement.setInt(1, id);
            return statement.executeUpdate() > 0;
        }
    }

    // Inilalagay ang laman ng Ingredient sa mga ? (1 hanggang 6) ng INSERT/UPDATE
    private void fillStatement(PreparedStatement statement, Ingredient item) throws SQLException {
        statement.setString(1, item.name);
        statement.setString(2, item.imageUrl);
        statement.setBigDecimal(3, item.quantity);
        statement.setString(4, item.unit);
        statement.setInt(5, item.minStock);
        if (item.expirationDate == null) {
            statement.setNull(6, Types.DATE);
        } else {
            statement.setDate(6, Date.valueOf(LocalDate.parse(item.expirationDate)));
        }
    }

    // Ginagawang Ingredient ang isang row mula sa database
    private Ingredient fromRow(ResultSet row) throws SQLException {
        Ingredient item = new Ingredient();
        item.id = row.getInt("id");
        item.name = row.getString("name");
        item.imageUrl = row.getString("image_url");
        BigDecimal quantity = row.getBigDecimal("quantity");
        item.quantity = quantity == null ? BigDecimal.ZERO : quantity;
        item.unit = row.getString("unit");
        item.minStock = row.getInt("min_stock");
        item.expirationDate = row.getString("expiration_date");
        item.createdAt = row.getString("created_at");
        item.updatedAt = row.getString("updated_at");
        return item;
    }
}