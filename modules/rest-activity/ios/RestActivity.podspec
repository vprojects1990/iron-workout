Pod::Spec.new do |s|
  s.name           = 'RestActivity'
  s.version        = '1.0.0'
  s.summary        = 'Starts, updates and ends the rest countdown Live Activity'
  s.description    = 'Local ActivityKit bridge for Iron Workout (no push)'
  s.license        = 'MIT'
  s.author         = 'Iron Workout'
  s.homepage       = 'https://github.com/vprojects1990/iron-workout'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/vprojects1990/iron-workout.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'ActivityKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = '**/*.swift'
end
