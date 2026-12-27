require 'xcodeproj'
require 'fileutils'
require 'json'
project_path = ARGV.fetch(0)
source = File.expand_path(ARGV.fetch(1))
abort 'Missing Swift UI test' unless File.file?(source)
project = Xcodeproj::Project.open(project_path)
apps = project.targets.select { |t| t.product_type == 'com.apple.product-type.application' }
abort 'Expected exactly one app target' unless apps.size == 1
app = apps.first
name = 'AfroEatQA'
abort 'QA target already exists; use clean Expo prebuild' if project.targets.any? { |t| t.name == name }
config = app.build_configurations.find { |c| c.name == 'Release' } or abort 'Missing Release config'
project_release = project.build_configurations.find { |c| c.name == 'Release' }
properties_file = File.join(File.dirname(project_path), 'Podfile.properties.json')
properties = File.file?(properties_file) ? JSON.parse(File.read(properties_file)) : {}
minimum = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] || project_release&.build_settings&.fetch('IPHONEOS_DEPLOYMENT_TARGET', nil) || properties['ios.deploymentTarget']
abort 'Cannot determine native iOS deployment target' unless minimum.to_s.match?(/\A\d+(\.\d+)*\z/)
qa_dir = File.join(File.dirname(project_path), name)
FileUtils.mkdir_p(qa_dir)
FileUtils.cp(source, File.join(qa_dir, 'AfroEatNavigationUITests.swift'))
qa = project.new_target(:ui_test_bundle, name, :ios, minimum.to_s, nil, :swift)
group = project.main_group.new_group(name, name)
ref = group.new_file('AfroEatNavigationUITests.swift')
qa.source_build_phase.add_file_reference(ref)
qa.add_dependency(app)
qa.build_configurations.each do |build|
  s = build.build_settings
  # Xcodeproj's PBXNativeTarget.product_name and product file reference do not
  # define the evaluated PRODUCT_NAME build setting. Without an explicit name
  # Xcode 26.6 produced -Runner.app/PlugIns/.xctest (run 52077339062).
  s['PRODUCT_NAME'] = name
  s['PRODUCT_MODULE_NAME'] = name
  s['PRODUCT_BUNDLE_IDENTIFIER'] = 'com.bkentreprise.afroeat.qa.uitests'
  s['GENERATE_INFOPLIST_FILE'] = 'YES'
  s['SWIFT_VERSION'] = '5.0'
  s['TEST_TARGET_NAME'] = app.name
  s['IPHONEOS_DEPLOYMENT_TARGET'] = minimum.to_s
  s['TARGETED_DEVICE_FAMILY'] = config.build_settings.fetch('TARGETED_DEVICE_FAMILY', '1,2')
  s.delete('INFOPLIST_FILE')
  s.delete('TEST_HOST')
  s.delete('BUNDLE_LOADER')
end
abort 'Unexpected QA product reference' unless qa.product_name == name && qa.product_reference.path == "#{name}.xctest"
abort 'Duplicate QA product reference' if project.targets.any? { |t| t != qa && t.respond_to?(:product_reference) && t.product_reference&.path == qa.product_reference.path }
abort 'Missing QA target product name' unless qa.build_configurations.all? { |c| c.build_settings['PRODUCT_NAME'] == name && c.build_settings['PRODUCT_MODULE_NAME'] == name }
attrs = project.root_object.attributes['TargetAttributes'] ||= {}
attrs[qa.uuid] ||= {}
attrs[qa.uuid]['TestTargetID'] = app.uuid
project.save
scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(app, qa, launch_target: true)
scheme.test_action.build_configuration = 'Release'
scheme.save_as(project_path, name, true)
puts "Generated isolated QA target: #{name} (#{app.name})"
