import ExpoModulesCore
import UIKit

public class IronGuidesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("IronGuides")
    View(IronGuideView.self) {
      Events("onLoaded", "onFailure")
      Prop("clip") { (view: IronGuideView, id: String) in view.show(id) }
      Prop("playing") { (view: IronGuideView, flag: Bool) in view.playing = flag }
      Prop("rate") { (view: IronGuideView, rate: Double) in view.rate = rate }
    }
  }
}

final class IronGuideView: ExpoView {
  let onLoaded = EventDispatcher()
  let onFailure = EventDispatcher()
  var playing = true { didSet { sync() } }
  var rate = 1.0 { didSet { sync() } }
  private var surface: UIView?
  private func sync() {
    if #available(iOS 18.0, *), let player = surface as? ExercisePlayerView {
      player.playbackRate = rate
      player.playing = playing
    }
  }
  override func layoutSubviews() {
    super.layoutSubviews()
    surface?.frame = bounds
  }
  func show(_ id: String) {
    guard #available(iOS 18.0, *), let folder = Bundle.main.url(forResource: "IronGuidesData", withExtension: nil) else {
      onFailure([:]); return
    }
    let library = ExerciseLibrary(folder: folder.appending(path: "data"))
    guard let exercise = try? library.exercises().first(where: { $0.id == id }) else { onFailure([:]); return }
    surface?.removeFromSuperview()
    let player = ExercisePlayerView(frame: bounds)
    player.theme = traitCollection.userInterfaceStyle == .dark ? .dark : .silver
    player.onReady = { [weak self] in self?.onLoaded([:]) }
    player.onError = { [weak self] _ in self?.onFailure([:]) }
    surface = player
    addSubview(player)
    sync()
    player.load(exercise, .male, from: library)
  }
}
