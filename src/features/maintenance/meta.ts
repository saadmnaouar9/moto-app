import { BatteryCharging, CircleDot, Droplet, Fan, Filter, Link2, Disc3, Wrench, Zap, Settings2, Hammer, type LucideIcon } from 'lucide-react-native';
import type { ServiceType } from '@/domain/types';

/** One icon per category (consistent across lists, chips and the form). */
export const SERVICE_ICON: Record<ServiceType, LucideIcon> = {
  oil_change: Droplet,
  oil_filter: Filter,
  air_filter: Fan,
  brake_pads: Disc3,
  brake_fluid: Droplet,
  tires: CircleDot,
  chain: Link2,
  battery: BatteryCharging,
  spark_plug: Zap,
  general_service: Settings2,
  repair: Hammer,
  custom: Wrench,
};

