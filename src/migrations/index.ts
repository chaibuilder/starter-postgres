import * as migration_20260802_104829_initial from './20260802_104829_initial';
import * as migration_20261130_070024_chaipro_0_5_4 from './20261130_070024_chaipro_0_5_4';

export const migrations = [
  {
    up: migration_20260802_104829_initial.up,
    down: migration_20260802_104829_initial.down,
    name: '20260802_104829_initial',
  },
  {
    up: migration_20261130_070024_chaipro_0_5_4.up,
    down: migration_20261130_070024_chaipro_0_5_4.down,
    name: '20261130_070024_chaipro_0_5_4'
  },
];
