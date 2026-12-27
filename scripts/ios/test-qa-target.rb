require 'xcodeproj'
require 'tmpdir'
require 'rexml/document'
require 'fileutils'

generator = File.expand_path(ARGV.fetch(0, File.join(__dir__, 'add-qa-target.rb')))
source = File.join(__dir__, 'AfroEatNavigationUITests.swift')
Dir.mktmpdir('afroeat-qa-target-') do |dir|
  path = File.join(dir, 'Afroeat.xcodeproj')
  project = Xcodeproj::Project.new(path)
  app = project.new_target(:application, 'Afroeat', :ios, '15.1', nil, :swift)
  # Exercise a project that doesn't supply a project-level PRODUCT_NAME.
  project.build_configurations.each { |c| c.build_settings.delete('PRODUCT_NAME') }
  app.build_configurations.each do |c|
    c.build_settings['PRODUCT_NAME'] = 'Afroeat'
    c.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = 'com.bkentreprise.afroeat'
  end
  project.save
  original = Xcodeproj::Project.open(path).targets.first.build_configurations.map { |c| [c.name, c.build_settings] }.to_h
  ARGV.replace([path, source])
  load generator
  generated = Xcodeproj::Project.open(path)
  apps = generated.targets.select { |t| t.name == 'Afroeat' }
  tests = generated.targets.select { |t| t.name == 'AfroEatQA' }
  abort 'Expected one app and one test target' unless apps.size == 1 && tests.size == 1
  qa = tests.first
  abort 'App target build settings changed' unless apps.first.build_configurations.map { |c| [c.name, c.build_settings] }.to_h == original
  abort 'Not a UI test product' unless qa.product_type == 'com.apple.product-type.bundle.ui-testing'
  abort 'Bad QA product reference' unless qa.product_name == 'AfroEatQA' && qa.product_reference.path == 'AfroEatQA.xctest'
  abort 'Unexpected build configurations' unless qa.build_configurations.map(&:name).sort == %w[Debug Release]
  qa.build_configurations.each do |c|
    s = c.build_settings
    abort "Missing explicit PRODUCT_NAME for #{c.name}" unless s['PRODUCT_NAME'] == 'AfroEatQA'
    abort "Missing explicit PRODUCT_MODULE_NAME for #{c.name}" unless s['PRODUCT_MODULE_NAME'] == 'AfroEatQA'
    abort 'Invalid test target name' unless s['TEST_TARGET_NAME'] == 'Afroeat'
    abort 'Unexpected test bundle ID' unless s['PRODUCT_BUNDLE_IDENTIFIER'] == 'com.bkentreprise.afroeat.qa.uitests'
    puts "#{c.name}: #{s['PRODUCT_NAME']}, #{s['PRODUCT_MODULE_NAME']}, #{qa.product_reference.path}"
  end
  abort 'Incorrect test source registration' unless qa.source_build_phase.files.map { |f| f.file_ref.path } == ['AfroEatNavigationUITests.swift']
  abort 'Missing app target dependency' unless qa.dependencies.map { |d| d.target.name } == ['Afroeat']
  scheme = REXML::Document.new(File.read(File.join(path, 'xcshareddata', 'xcschemes', 'AfroEatQA.xcscheme')))
  test_action = REXML::XPath.first(scheme, '/Scheme/TestAction')
  abort 'Wrong Release test scheme' unless test_action.attributes['buildConfiguration'] == 'Release'
  testables = REXML::XPath.match(test_action, 'Testables/TestableReference/BuildableReference')
  abort 'Wrong testable reference' unless testables.size == 1 && testables.first.attributes['BlueprintName'] == 'AfroEatQA' && testables.first.attributes['BuildableName'] == 'AfroEatQA.xctest'
  puts "PASS: Xcodeproj #{Xcodeproj::VERSION}; app unchanged, one QA target, one source, one Release testable"
end
