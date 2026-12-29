#!/usr/bin/env python3
import base64
import csv
import json
import random
import statistics
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "Plan_B_Synthetic_KNN_Dataset_10000.csv"
OUTPUT = ROOT / "src" / "knnModel.json"
EXPECTED_COLUMNS = {
    "scenario_id",
    "user_id",
    "group_size",
    "occasion",
    "budget_choice",
    "max_budget_per_person_eur",
    "available_time",
    "available_time_minutes",
    "mood",
    "selected_area",
    "selected_categories",
    "candidate_business",
    "candidate_category",
    "candidate_area",
    "candidate_location_details",
    "label_interested",
}
NEIGHBOR_CHOICES = (11, 21, 31, 41, 51)


def load_rows():
    with SOURCE.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        missing = EXPECTED_COLUMNS - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"CSV is missing required columns: {sorted(missing)}")
        rows = list(reader)
    if len(rows) != 10_000:
        raise ValueError(f"Expected 10,000 synthetic training rows, got {len(rows)}")
    for row in rows:
        if row["label_interested"] not in {"0", "1"}:
            raise ValueError(f"Unexpected label value: {row['label_interested']!r}")
    return rows


def scaled_byte(value, minimum, maximum):
    value = min(maximum, max(minimum, float(value)))
    return int(255 * (value - minimum) / (maximum - minimum) + 0.5)


def make_schema(rows):
    budget_defaults = {}
    for choice in sorted({row["budget_choice"] for row in rows}):
        budget_defaults[choice] = statistics.median(
            float(row["max_budget_per_person_eur"])
            for row in rows
            if row["budget_choice"] == choice
        )
    return {
        "occasion": sorted({row["occasion"] for row in rows}),
        "budgetChoice": sorted({row["budget_choice"] for row in rows}),
        "mood": sorted({row["mood"] for row in rows}),
        "area": sorted({row["selected_area"] for row in rows}),
        "selectedCategory": sorted({
            category.strip()
            for row in rows
            for category in row["selected_categories"].split("|")
            if category.strip()
        }),
        "candidateCategory": sorted({row["candidate_category"] for row in rows}),
        "budgetChoiceDefaultMaximumEur": budget_defaults,
        "defaultMaximumBudgetPerPersonEur": statistics.median(
            float(row["max_budget_per_person_eur"]) for row in rows
        ),
        "numericScales": {
            "groupSize": [1, 4],
            "maxBudgetPerPersonEur": [0, 60],
            "availableTimeMinutes": [30, 240],
        },
    }


def encode_row(row, schema):
    selected_categories = {
        category.strip()
        for category in row["selected_categories"].split("|")
        if category.strip()
    }

    def category_index(value, vocabulary):
        return vocabulary.index(value)

    selected_category_mask = sum(
        1 << index
        for index, category in enumerate(schema["selectedCategory"])
        if category in selected_categories
    )
    return bytes((
        category_index(row["occasion"], schema["occasion"]),
        category_index(row["budget_choice"], schema["budgetChoice"]),
        category_index(row["mood"], schema["mood"]),
        category_index(row["selected_area"], schema["area"]),
        selected_category_mask & 255,
        selected_category_mask >> 8,
        category_index(row["candidate_category"], schema["candidateCategory"]),
        scaled_byte(row["group_size"], 1, 4),
        scaled_byte(row["max_budget_per_person_eur"], 0, 60),
        scaled_byte(row["available_time_minutes"], 30, 240),
    ))


def squared_distance(left, right):
    distance = 0
    for index in (0, 1, 2, 3, 6):
        if left[index] != right[index]:
            distance += 2 * 255 * 255
    left_mask = left[4] | (left[5] << 8)
    right_mask = right[4] | (right[5] << 8)
    distance += (left_mask ^ right_mask).bit_count() * 255 * 255
    for index in (7, 8, 9):
        distance += (left[index] - right[index]) ** 2
    return distance


def area_index(rows, schema):
    index = {area: [] for area in schema["area"]}
    for row_number, row in enumerate(rows):
        index[row["selected_area"]].append(row_number)
    return index


def predict_probability(vector, area, vectors, labels, indices, neighbor_count):
    area_rows = indices.get(area, [])
    if not area_rows:
        return 0.0
    distances = []
    for row_number in area_rows:
        neighbor = vectors[row_number]
        distance = squared_distance(vector, neighbor)
        distances.append((distance, row_number))
    distances.sort()
    nearest = distances[:min(neighbor_count, len(distances))]
    return sum(labels[row_number] for _, row_number in nearest) / len(nearest)


def evaluate(rows, schema):
    users = sorted({row["user_id"] for row in rows})
    random.Random(2026).shuffle(users)
    test_count = max(1, round(len(users) * 0.15))
    validation_count = max(1, round(len(users) * 0.15))
    test_users = set(users[:test_count])
    validation_users = set(users[test_count:test_count + validation_count])
    fit_users = set(users[test_count + validation_count:])

    def eligible(user_ids):
        return [
            row for row in rows
            if row["user_id"] in user_ids and row["selected_area"] == row["candidate_area"]
        ]

    fit_rows = eligible(fit_users)
    validation_rows = eligible(validation_users)
    test_rows = eligible(test_users)
    fit_vectors = [encode_row(row, schema) for row in fit_rows]
    fit_labels = [int(row["label_interested"]) for row in fit_rows]
    fit_indices = area_index(fit_rows, schema)

    validation_predictions = {}
    for k in NEIGHBOR_CHOICES:
        validation_predictions[k] = [
            predict_probability(
                encode_row(row, schema),
                row["selected_area"],
                fit_vectors,
                fit_labels,
                fit_indices,
                k,
            )
            for row in validation_rows
        ]

    def brier_score(actual, predicted):
        return sum((label - probability) ** 2 for label, probability in zip(actual, predicted)) / len(actual)

    validation_labels = [int(row["label_interested"]) for row in validation_rows]
    chosen_k = min(
        NEIGHBOR_CHOICES,
        key=lambda k: (brier_score(validation_labels, validation_predictions[k]), k),
    )

    combined_rows = fit_rows + validation_rows
    combined_vectors = fit_vectors + [encode_row(row, schema) for row in validation_rows]
    combined_labels = fit_labels + validation_labels
    combined_indices = area_index(combined_rows, schema)
    test_labels = [int(row["label_interested"]) for row in test_rows]
    test_predictions = [
        predict_probability(
            encode_row(row, schema),
            row["selected_area"],
            combined_vectors,
            combined_labels,
            combined_indices,
            chosen_k,
        )
        for row in test_rows
    ]
    predicted_labels = [int(value >= 0.5) for value in test_predictions]
    true_positive = sum(actual == 1 and predicted == 1 for actual, predicted in zip(test_labels, predicted_labels))
    false_positive = sum(actual == 0 and predicted == 1 for actual, predicted in zip(test_labels, predicted_labels))
    false_negative = sum(actual == 1 and predicted == 0 for actual, predicted in zip(test_labels, predicted_labels))
    accuracy = sum(actual == predicted for actual, predicted in zip(test_labels, predicted_labels)) / len(test_labels)
    precision = true_positive / (true_positive + false_positive) if true_positive + false_positive else 0.0
    recall = true_positive / (true_positive + false_negative) if true_positive + false_negative else 0.0
    positive_rate = sum(test_labels) / len(test_labels)
    majority_accuracy = max(positive_rate, 1 - positive_rate)
    baseline_brier = positive_rate * (1 - positive_rate)

    return {
        "chosenK": chosen_k,
        "validationBrierByK": {
            str(k): round(brier_score(validation_labels, validation_predictions[k]), 4)
            for k in NEIGHBOR_CHOICES
        },
        "testRows": len(test_rows),
        "testUserCount": len(test_users),
        "testPositiveRate": round(positive_rate, 4),
        "testAccuracy": round(accuracy, 4),
        "testMajorityBaselineAccuracy": round(majority_accuracy, 4),
        "testMajorityBaselineBrier": round(baseline_brier, 4),
        "testPrecision": round(precision, 4),
        "testRecall": round(recall, 4),
        "testBrier": round(brier_score(test_labels, test_predictions), 4),
    }


def main():
    rows = load_rows()
    schema = make_schema(rows)
    evaluation = evaluate(rows, schema)

    eligible_rows = [
        row for row in rows
        if row["selected_area"] == row["candidate_area"]
    ]
    vectors = [encode_row(row, schema) for row in eligible_rows]
    labels = bytes(int(row["label_interested"]) for row in eligible_rows)
    area_rows = area_index(eligible_rows, schema)
    feature_names = []
    for feature, key in (
        ("occasion", "occasion"),
        ("budgetChoice", "budgetChoice"),
        ("mood", "mood"),
        ("selectedArea", "area"),
        ("selectedCategory", "selectedCategory"),
        ("candidateCategory", "candidateCategory"),
    ):
        feature_names.extend(f"{feature}:{value}" for value in schema[key])
    feature_names.extend((
        "groupSize:minmax",
        "maxBudgetPerPersonEur:minmax",
        "availableTimeMinutes:minmax",
    ))
    if len(vectors) != len(labels):
        raise RuntimeError("Training feature and label counts do not match")
    if any(len(vector) != 10 for vector in vectors):
        raise RuntimeError("Compact feature vector does not have the expected ten values")

    model = {
        "version": 2,
        "algorithm": "uniform-euclidean-knn-compact",
        "k": evaluation["chosenK"],
        "featureNames": feature_names,
        "compactFeatureCount": 10,
        "schema": schema,
        "trainingRows": len(eligible_rows),
        "sourceRows": len(rows),
        "excludedOutOfAreaRows": len(rows) - len(eligible_rows),
        "positiveLabels": sum(labels),
        "trainingVectorsBase64": base64.b64encode(b"".join(vectors)).decode("ascii"),
        "trainingLabelsBase64": base64.b64encode(labels).decode("ascii"),
        "areaRowIndices": area_rows,
    }
    OUTPUT.write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps({
        "modelOutput": str(OUTPUT.relative_to(ROOT)),
        "trainingRows": len(eligible_rows),
        "featureCount": len(feature_names),
        "selectedK": evaluation["chosenK"],
        "excludedOutOfAreaRows": len(rows) - len(eligible_rows),
        "validationBrierByK": evaluation["validationBrierByK"],
        "groupedHoldoutTest": {
            key: value for key, value in evaluation.items() if key not in {"validationBrierByK"}
        },
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
