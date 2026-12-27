import Foundation
import Vision
import ImageIO

guard CommandLine.arguments.count == 2 else { fatalError("Expected simulator screenshot path") }
let url = URL(fileURLWithPath: CommandLine.arguments[1])
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["en-US", "fr-FR"]
request.usesLanguageCorrection = true
let handler = VNImageRequestHandler(url: url, options: [:])
try handler.perform([request])
let rows = (request.results ?? []).compactMap { result -> String? in
    guard let candidate = result.topCandidates(1).first, candidate.confidence >= 0.25 else { return nil }
    return candidate.string
}
FileHandle.standardOutput.write(try JSONEncoder().encode(rows))
