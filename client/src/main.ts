import Phaser from 'phaser'
import { sanitizeName, worldToTile, type ShelfRecord } from '@sodoroom/shared'
import { BootScene } from './game/BootScene.ts'
import { WorldScene } from './game/WorldScene.ts'
import { getBrowserId } from './identity.ts'
import { MapLoader } from './map-loader.ts'
import { Net } from './net.ts'
import { mountUi } from './ui.ts'

const net = new Net()
const mapLoader = new MapLoader()

const lockBrowserZoom = () => {
  const block = (event: Event) => {
    event.preventDefault()
  }
  window.addEventListener(
    'keydown',
    (event) => {
      if (!(event.metaKey || event.ctrlKey)) {
        return
      }
      if (event.key === '+' || event.key === '-' || event.key === '=' || event.key === '_' || event.key === '0') {
        block(event)
      }
    },
    { passive: false },
  )
  window.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey) {
        block(event)
      }
    },
    { passive: false },
  )
}

const startGame = (
  onShelf: (shelf: ShelfRecord) => void,
  onNewBook: (shelf: ShelfRecord) => void,
  onShelfPrompt: (shelf: ShelfRecord | null) => void,
) => {
  const bootData = { mapLoader, net, onShelf, onNewBook, onShelfPrompt }
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game-root',
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: '#000000',
    pixelArt: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [new BootScene(bootData), new WorldScene()],
  })
}

const boot = async () => {
  lockBrowserZoom()
  await mapLoader.loadIndex()
  await mapLoader.ensureAround(mapLoader.manifest?.spawnTx ?? 0, mapLoader.manifest?.spawnTy ?? 0)

  let game: Phaser.Game | null = null
  const ui = mountUi(net, async (rawName) => {
    const name = sanitizeName(rawName)
    if (!name) {
      ui.toast('Введите имя до 24 символов')
      return
    }
    await net.connect()
    const welcomed = net.waitWelcome()
    net.send({ type: 'join', name, browserId: getBrowserId() })
    const welcome = await welcomed
    await mapLoader.ensureAround(worldToTile(welcome.x), worldToTile(welcome.y))
    ui.enterWorld()
    game = startGame(
      (shelf) => ui.openShelf(shelf),
      (shelf) => ui.newBook(shelf),
      (shelf) => ui.setShelfPrompt(shelf),
    )
    window.setInterval(() => {
      const scene = game?.scene.getScene('world')
      if (scene instanceof WorldScene) {
        scene.setChatOpen(ui.isChatOpen())
        scene.setPanelOpen(ui.isPanelOpen())
      }
    }, 100)
  })

  net.on((message) => {
    ui.onServer(message)
    const scene = game?.scene.getScene('world')
    if (scene instanceof WorldScene) {
      scene.setPanelOpen(ui.isPanelOpen())
    }
  })
}

void boot()
