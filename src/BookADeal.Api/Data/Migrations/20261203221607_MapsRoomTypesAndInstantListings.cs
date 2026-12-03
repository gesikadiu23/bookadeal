using System.Globalization;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BookADeal.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class MapsRoomTypesAndInstantListings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // ---------- Map pins ----------
            migrationBuilder.AddColumn<double>(name: "Latitude", table: "Properties", type: "REAL", nullable: true);
            migrationBuilder.AddColumn<double>(name: "Longitude", table: "Properties", type: "REAL", nullable: true);

            // ---------- Room types ----------
            migrationBuilder.CreateTable(
                name: "RoomTypes",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    PropertyId = table.Column<int>(type: "INTEGER", nullable: false),
                    Name = table.Column<string>(type: "TEXT", nullable: false),
                    Description = table.Column<string>(type: "TEXT", nullable: false),
                    Units = table.Column<int>(type: "INTEGER", nullable: false),
                    MaxGuests = table.Column<int>(type: "INTEGER", nullable: false),
                    Bedrooms = table.Column<int>(type: "INTEGER", nullable: false),
                    BasePricePerNight = table.Column<double>(type: "REAL", nullable: false),
                    WeekendPricePerNight = table.Column<double>(type: "REAL", nullable: true),
                    SortOrder = table.Column<int>(type: "INTEGER", nullable: false),
                    IsArchived = table.Column<bool>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RoomTypes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RoomTypes_Properties_PropertyId",
                        column: x => x.PropertyId,
                        principalTable: "Properties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });
            migrationBuilder.CreateIndex(name: "IX_RoomTypes_PropertyId", table: "RoomTypes", column: "PropertyId");

            // Every existing listing becomes one room type with its rooms and price, named like Catalog.DefaultRoomName.
            migrationBuilder.Sql("""
                INSERT INTO RoomTypes (PropertyId, Name, Description, Units, MaxGuests, Bedrooms, BasePricePerNight, WeekendPricePerNight, SortOrder, IsArchived)
                SELECT Id,
                    CASE
                        WHEN Type = 'Villa' THEN 'Whole villa'
                        WHEN Type = 'Apartment' THEN CASE
                            WHEN Bedrooms <= 0 THEN 'Studio'
                            WHEN Bedrooms = 1 THEN 'One-bedroom apartment'
                            WHEN Bedrooms = 2 THEN 'Two-bedroom apartment'
                            WHEN Bedrooms = 3 THEN 'Three-bedroom apartment'
                            ELSE Bedrooms || '-bedroom apartment' END
                        WHEN Type = 'Hostel' THEN CASE WHEN MaxGuestsPerUnit <= 1 THEN 'Bed in a shared dorm' ELSE 'Private room' END
                        ELSE CASE
                            WHEN MaxGuestsPerUnit <= 1 THEN 'Single room'
                            WHEN MaxGuestsPerUnit = 2 THEN 'Double room'
                            WHEN MaxGuestsPerUnit = 3 THEN 'Triple room'
                            ELSE 'Family room' END
                    END,
                    '', Units, MaxGuestsPerUnit, Bedrooms, BasePricePerNight, NULL, 0, 0
                FROM Properties;
                """);

            // Bookings, offers and calendar days belong to that room type.
            migrationBuilder.AddColumn<int>(name: "RoomTypeId", table: "Bookings", type: "INTEGER", nullable: false, defaultValue: 0);
            migrationBuilder.AddColumn<int>(name: "RoomTypeId", table: "Offers", type: "INTEGER", nullable: false, defaultValue: 0);
            migrationBuilder.AddColumn<int>(name: "RoomTypeId", table: "CalendarDays", type: "INTEGER", nullable: false, defaultValue: 0);
            foreach (var table in new[] { "Bookings", "Offers", "CalendarDays" })
                migrationBuilder.Sql($"UPDATE {table} SET RoomTypeId = (SELECT r.Id FROM RoomTypes r WHERE r.PropertyId = {table}.PropertyId);");

            migrationBuilder.DropIndex(name: "IX_CalendarDays_PropertyId_Date", table: "CalendarDays");
            migrationBuilder.CreateIndex(name: "IX_CalendarDays_PropertyId_Date", table: "CalendarDays", columns: new[] { "PropertyId", "Date" });
            migrationBuilder.CreateIndex(name: "IX_CalendarDays_RoomTypeId_Date", table: "CalendarDays", columns: new[] { "RoomTypeId", "Date" }, unique: true);
            migrationBuilder.CreateIndex(name: "IX_Bookings_RoomTypeId_CheckIn_CheckOut", table: "Bookings", columns: new[] { "RoomTypeId", "CheckIn", "CheckOut" });
            migrationBuilder.CreateIndex(name: "IX_Offers_RoomTypeId", table: "Offers", column: "RoomTypeId");

            migrationBuilder.AddForeignKey(
                name: "FK_Bookings_RoomTypes_RoomTypeId", table: "Bookings", column: "RoomTypeId",
                principalTable: "RoomTypes", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(
                name: "FK_CalendarDays_RoomTypes_RoomTypeId", table: "CalendarDays", column: "RoomTypeId",
                principalTable: "RoomTypes", principalColumn: "Id", onDelete: ReferentialAction.Cascade);
            migrationBuilder.AddForeignKey(
                name: "FK_Offers_RoomTypes_RoomTypeId", table: "Offers", column: "RoomTypeId",
                principalTable: "RoomTypes", principalColumn: "Id", onDelete: ReferentialAction.Restrict);

            // The listing's own room and price columns now live on its room type.
            migrationBuilder.DropColumn(name: "BasePricePerNight", table: "Properties");
            migrationBuilder.DropColumn(name: "Bedrooms", table: "Properties");
            migrationBuilder.DropColumn(name: "MaxGuestsPerUnit", table: "Properties");
            migrationBuilder.DropColumn(name: "Units", table: "Properties");

            // ---------- No more review before going live ----------
            migrationBuilder.Sql("UPDATE Properties SET Status = 'Active' WHERE Status = 'PendingReview';");

            // ---------- Pins for the seeded demo listings ----------
            // Databases seeded before maps existed: pin the listings the seed made (the same spots as SeedData.Pins).
            // Only the seed's own @bookadeal.test hosts, and only where there's no pin yet. Other listings get theirs
            // when their host next edits them (the editor asks for a pin), or from tools/demo-listings -UpdateOnly.
            foreach (var (name, lat, lng) in SeededPins)
            {
                migrationBuilder.Sql(string.Create(CultureInfo.InvariantCulture,
                    $"UPDATE Properties SET Latitude = {lat}, Longitude = {lng} WHERE Name = '{name.Replace("'", "''")}' AND Latitude IS NULL AND OwnerId IN (SELECT Id FROM Users WHERE Email LIKE '%@bookadeal.test');"));
            }
        }

        private static readonly (string Name, double Lat, double Lng)[] SeededPins =
        [
            ("Blloku Loft Apartments", 41.321815, 19.81833),
            ("Skanderbeg Square Hotel", 41.32607, 19.818685),
            ("Grand Park Residence", 41.30833, 19.808602),
            ("Tirana e Re Boutique", 41.316932, 19.808646),
            ("Pyramid View Suites", 41.320922, 19.820268),
            ("Komuna Garden Guesthouse", 41.314658, 19.80799),
            ("Dajti Mountain Lodge", 41.364009, 19.89044),
            ("Golem Beach Resort", 41.249419, 19.522984),
            ("Durrës Old Town Rooms", 41.313723, 19.44619),
            ("Adriatic Pearl Hotel", 41.293893, 19.505662),
            ("Currila Cliff Villa", 41.326028, 19.427138),
            ("Lungomare Suites Vlorë", 40.448042, 19.493124),
            ("Radhimë Bay Apartments", 40.368952, 19.486535),
            ("Uji i Ftohtë Boutique", 40.42176, 19.493746),
            ("Orikum Marina Hotel", 40.3315, 19.467938),
            ("Zvërnec Lagoon Retreat", 40.517198, 19.40842),
            ("Sarandë Promenade Hotel", 39.876354, 20.011692),
            ("Lukovë Olive Villa", 39.993688, 19.90687),
            ("Butrint Gate Guesthouse", 39.846779, 20.027954),
            ("Ionian Sky Apartments", 39.877007, 20.010624),
            ("Mirror Beach Resort", 39.803423, 20.007922),
            ("Ksamil Islands Hotel", 39.777744, 20.002879),
            ("Bora Bora Beach Rooms", 39.772268, 19.999985),
            ("Ksamil Blue Villa", 39.776447, 20.003931),
            ("Lemon Grove Apartments", 39.766377, 20.004877),
            ("Himarë Old Town Stone House", 40.118784, 19.731211),
            ("Livadhi Beach Hotel", 40.107766, 19.729106),
            ("Jale Bay Bungalows", 40.120137, 19.705402),
            ("Riviera Cliff Apartments", 40.09196, 19.756768),
            ("Mangalem Heritage Hotel", 40.706269, 19.950075),
            ("Gorica Riverside Rooms", 40.702957, 19.946237),
            ("Berat Castle Guesthouse", 40.708961, 19.946507),
            ("Osum Canyon Lodge", 40.505898, 20.226722),
            ("Gjirokastër Stone Mansion", 40.07472, 20.140877),
            ("Castle Hill Rooms", 40.072332, 20.13915),
            ("Drino Valley Retreat", 40.099854, 20.198895),
            ("Theth Valley Guesthouse", 42.39176, 19.782211),
            ("Blue Eye Chalet", 42.354287, 19.77089),
            ("Lock-in Tower Lodge", 42.384891, 19.783277),
            ("Peaks of the Balkans Hut", 42.40512, 19.808492),
            ("Shkodër Lake Resort", 42.056826, 19.457827),
            ("Pedonalja Boutique Hotel", 42.069894, 19.515389),
            ("Rozafa View Apartments", 42.047323, 19.495064),
            ("Tirana Central Hostel", 41.32613, 19.817246),
            ("Dhërmi Sunset Studios", 40.142417, 19.64292),
            ("Valbona River Cabins", 42.446709, 19.882954),
        ];

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Bookings_RoomTypes_RoomTypeId",
                table: "Bookings");

            migrationBuilder.DropForeignKey(
                name: "FK_CalendarDays_RoomTypes_RoomTypeId",
                table: "CalendarDays");

            migrationBuilder.DropForeignKey(
                name: "FK_Offers_RoomTypes_RoomTypeId",
                table: "Offers");

            migrationBuilder.DropTable(
                name: "RoomTypes");

            migrationBuilder.DropIndex(
                name: "IX_Offers_RoomTypeId",
                table: "Offers");

            migrationBuilder.DropIndex(
                name: "IX_CalendarDays_PropertyId_Date",
                table: "CalendarDays");

            migrationBuilder.DropIndex(
                name: "IX_CalendarDays_RoomTypeId_Date",
                table: "CalendarDays");

            migrationBuilder.DropIndex(
                name: "IX_Bookings_RoomTypeId_CheckIn_CheckOut",
                table: "Bookings");

            migrationBuilder.DropColumn(
                name: "Latitude",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "Longitude",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "RoomTypeId",
                table: "Offers");

            migrationBuilder.DropColumn(
                name: "RoomTypeId",
                table: "CalendarDays");

            migrationBuilder.DropColumn(
                name: "RoomTypeId",
                table: "Bookings");

            migrationBuilder.AddColumn<double>(
                name: "BasePricePerNight",
                table: "Properties",
                type: "REAL",
                nullable: false,
                defaultValue: 0.0);

            migrationBuilder.AddColumn<int>(
                name: "Bedrooms",
                table: "Properties",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "MaxGuestsPerUnit",
                table: "Properties",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Units",
                table: "Properties",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateIndex(
                name: "IX_CalendarDays_PropertyId_Date",
                table: "CalendarDays",
                columns: new[] { "PropertyId", "Date" },
                unique: true);
        }
    }
}
