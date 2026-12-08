FROM eclipse-temurin:21-jdk
WORKDIR /app
COPY index.html styles.css effect.js ./
COPY ["INGREDIENTS LIST", "./INGREDIENTS LIST"]
COPY backend/*.java ./backend/
COPY backend/lib ./backend/lib
WORKDIR /app/backend
RUN javac -encoding UTF-8 -cp "lib/*" -d out *.java
CMD ["java", "-cp", "out:lib/*", "PantryServer"]
