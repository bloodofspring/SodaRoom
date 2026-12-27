import Phaser from 'phaser'
import type { ShelfRecord } from '@sodoroom/shared'
import type { MapLoader } from '../map-loader.ts'
import type { Net } from '../net.ts'
import { ENV_ATLAS_KEY, ENV_ATLAS_URL } from './env-atlas.ts'

export type WorldBootData = {
  mapLoader: MapLoader
  net: Net
  onShelf: (shelf: ShelfRecord) => void
  onNewBook: (shelf: ShelfRecord) => void
  onShelfPrompt: (shelf: ShelfRecord | null) => void
}

export class BootScene extends Phaser.Scene {
  constructor(private readonly bootData: WorldBootData) {
    super('boot')
  }

  preload() {
    this.load.image(ENV_ATLAS_KEY, ENV_ATLAS_URL)
  }

  create() {
    this.scene.start('world', this.bootData)
  }
}
