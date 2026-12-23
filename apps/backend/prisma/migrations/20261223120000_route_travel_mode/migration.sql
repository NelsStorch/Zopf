-- How the team of a route moves: on foot (default) or by car.

CREATE TYPE "TravelMode" AS ENUM ('FOOT', 'CAR');

ALTER TABLE "routes" ADD COLUMN "travelMode" "TravelMode" NOT NULL DEFAULT 'FOOT';
