# bookadeal.com: one container serving the React app and the API.

# ---------- 1. Front end ----------
FROM node:24-bookworm-slim AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
# Vite writes into ../src/BookADeal.Api/wwwroot (see vite.config.ts).
RUN npm run build

# ---------- 2. API ----------
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY nuget.config ./
COPY src/BookADeal.Api/BookADeal.Api.csproj src/BookADeal.Api/
RUN dotnet restore src/BookADeal.Api/BookADeal.Api.csproj
COPY src/BookADeal.Api/ src/BookADeal.Api/
COPY --from=web /src/src/BookADeal.Api/wwwroot src/BookADeal.Api/wwwroot
RUN dotnet publish src/BookADeal.Api/BookADeal.Api.csproj -c Release -o /app --no-restore

# ---------- 3. Runtime ----------
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /app ./
# SQLite file and uploaded photos live here. On Render's free plan this disk resets on every deploy.
RUN mkdir -p /app/App_Data && chown -R $APP_UID /app
USER $APP_UID
ENV ASPNETCORE_ENVIRONMENT=Production \
    ConnectionStrings__Default="Data Source=/app/App_Data/bookadeal.db"
EXPOSE 8080
ENTRYPOINT ["dotnet", "BookADeal.Api.dll"]
