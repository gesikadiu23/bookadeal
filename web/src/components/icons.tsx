import {
  AirVent,
  Baby,
  BadgeCheck,
  Bath,
  BedDouble,
  Building,
  Bus,
  Car,
  Castle,
  Coffee,
  ConciergeBell,
  Dumbbell,
  Fence,
  Landmark,
  Mountain,
  PawPrint,
  Ship,
  Sparkles,
  Trees,
  Umbrella,
  UtensilsCrossed,
  Waves,
  Wifi,
  CigaretteOff,
  Droplets,
  Home,
  type LucideIcon,
} from "lucide-react";

const facility: Record<string, LucideIcon> = {
  "Free WiFi": Wifi,
  "Air conditioning": AirVent,
  Parking: Car,
  "Swimming pool": Waves,
  "Private pool": Droplets,
  "Sea view": Umbrella,
  Balcony: Fence,
  "Private bathroom": Bath,
  "Double bed": BedDouble,
  "Room service": ConciergeBell,
  "Fitness center": Dumbbell,
  Jacuzzi: Sparkles,
  "Non-smoking rooms": CigaretteOff,
  "Breakfast included": Coffee,
  Kitchen: UtensilsCrossed,
  "Pet friendly": PawPrint,
  "Airport shuttle": Bus,
  "Family rooms": Baby,
};

const tag: Record<string, LucideIcon> = {
  Beach: Umbrella,
  Nature: Trees,
  Village: Home,
  Mountain: Mountain,
  "Water activities": Ship,
  City: Building,
  Historic: Castle,
};

export function FacilityIcon({ name }: { name: string }) {
  const Icon = facility[name] ?? BadgeCheck;
  return <Icon aria-hidden />;
}

export function TagIcon({ name }: { name: string }) {
  const Icon = tag[name] ?? Landmark;
  return <Icon aria-hidden />;
}
