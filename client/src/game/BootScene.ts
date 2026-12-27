import Phaser from 'phaser'
import type { ShelfRecord } from '@sodoroom/shared'
import type { MapLoader } from '../map-loader.ts'
import type { Net } from '../net.ts'

export type WorldBootData = {
  mapLoader: MapLoader
  net: Net
  onShelf: (shelf: ShelfRecord) => void
  onShelfPrompt: (visible: boolean) => void
}

export class BootScene extends Phaser.Scene {
  constructor(private readonly bootData: WorldBootData) {
    super('boot')
  }

  create() {
    this.scene.start('world', this.bootData)
  }
}
