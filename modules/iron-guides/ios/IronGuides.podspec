Pod::Spec.new do |s|
  s.name           = 'IronGuides'
  s.version        = '1.0.0'
  s.summary        = 'Offline exercise guides'
  s.description = 'Offline exercise guide player for Iron Workout'
  s.license        = 'MIT'
  s.author         = 'Iron Workout'
  s.homepage       = 'https://github.com/vprojects1990/iron-workout'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.0'
  s.source         = { git: 'https://github.com/vprojects1990/iron-workout.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'RealityKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.resources = "IronGuidesData"
  s.source_files = '**/*.swift'
end
