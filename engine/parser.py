import sys
import os
import json
import re
import torch
from transformers import Qwen2_5_VLForConditionalGeneration, AutoProcessor
from qwen_vl_utils import process_vision_info

# ==========================================
# 1. GLOBAL MODEL INITIALIZATION
# ==========================================
# Note: Since Node.js spawns this script per request, loading the model here 
# will cause a "cold start" delay for each upload. For production, consider 
# wrapping this Python script in a local FastAPI server to keep the model in memory.

try:
    vision_model = Qwen2_5_VLForConditionalGeneration.from_pretrained(
        "Qwen/Qwen2.5-VL-7B-Instruct", 
        torch_dtype=torch.bfloat16, 
        device_map="auto"
    )
    vision_processor = AutoProcessor.from_pretrained("Qwen/Qwen2.5-VL-7B-Instruct")
except Exception as e:
    # We print to stderr so it doesn't corrupt the JSON stdout
    print(f"Warning: Could not load Qwen model automatically. {str(e)}", file=sys.stderr)


# ==========================================
# 2. EXTRACTION ROUTING LOGIC
# ==========================================
def process_with_docling(file_path):
    """Handles structured PDFs using Docling."""
    try:
        from docling.document_converter import DocumentConverter
        converter = DocumentConverter()
        result = converter.convert(file_path)
        return result.document.export_to_markdown()
    except Exception as e:
        raise RuntimeError(f"Docling PDF parsing failed for {os.path.basename(file_path)}: {str(e)}")

def process_with_qwen_vl(file_path):
    """Handles Images (PNG, JPG) using local Qwen2.5-VL."""
    try:
        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "image", "image": file_path},
                    {"type": "text", "text": "Extract all technical specifications, tables, and text from this document image accurately. Format the output clearly."}
                ],
            }
        ]

        text = vision_processor.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        image_inputs, video_inputs = process_vision_info(messages)
        
        inputs = vision_processor(
            text=[text],
            images=image_inputs,
            videos=video_inputs,
            padding=True,
            return_tensors="pt",
        ).to("cuda") 

        generated_ids = vision_model.generate(**inputs, max_new_tokens=2048)
        generated_ids_trimmed = [
            out_ids[len(in_ids):] for in_ids, out_ids in zip(inputs.input_ids, generated_ids)
        ]
        
        extracted_text = vision_processor.batch_decode(
            generated_ids_trimmed, skip_special_tokens=True, clean_up_tokenization_spaces=False
        )[0]
        
        return extracted_text
    except Exception as e:
        raise RuntimeError(f"Qwen2.5-VL image processing failed for {os.path.basename(file_path)}: {str(e)}")

def extract_content(file_path):
    """Routes the file to the correct processor based on its extension."""
    ext = os.path.splitext(file_path)[1].lower()
    
    if ext == '.pdf':
        return process_with_docling(file_path)
    elif ext in ['.png', '.jpg', '.jpeg']:
        return process_with_qwen_vl(file_path)
    elif ext == '.txt':
        with open(file_path, 'r', encoding='utf-8') as f:
            return f.read()
    else:
        raise ValueError(f"Unsupported file format provided: {ext}")


# ==========================================
# 3. MAIN EVALUATION PIPELINE
# ==========================================
def run_compliance_audit(spec_path, vendor_path):
    # Step A: Extract content dynamically based on file type
    tender_content = extract_content(spec_path)
    vendor_content = extract_content(vendor_path)
    
    # Step B: LLM Comparison Engine Setup
    json_schema = """
    {
        "total_chunks_processed": 1,
        "matrix_data": [
            {
                "chunk_id": 1,
                "compliance_matrix": {
                    "REQ-001": {
                        "requirement": "Description of tender requirement",
                        "status": "COMPLIANT / NON-COMPLIANT / PARTIAL",
                        "remarks": "Explanation based on vendor document"
                    }
                }
            }
        ]
    }
    """

    system_prompt = (
        "You are an expert compliance auditor. Your job is to compare a Tender Specification "
        "document against a Vendor Specification document. "
        "You must output ONLY valid JSON matching this exact schema: \n" + json_schema
    )

    user_prompt = f"""
    TENDER SPECIFICATION:
    {tender_content}
    
    VENDOR SPECIFICATION:
    {vendor_content}
    
    Evaluate the vendor's compliance to the tender requirements. 
    Output strictly in JSON without any markdown formatting.
    """

    # ----------------------------------------------------------------
    # ACTION REQUIRED: Insert your local text LLM inference code here.
    # Feed `system_prompt` and `user_prompt` into your LLM.
    # ----------------------------------------------------------------
    
    # --- TEMPORARY MOCK DATA (Replace with actual LLM output string) ---
    llm_output = """
    {
        "total_chunks_processed": 1,
        "matrix_data": [
            {
                "chunk_id": 1,
                "compliance_matrix": {
                    "REQ-001": {
                        "requirement": "Verify End-to-End processing.",
                        "status": "COMPLIANT",
                        "remarks": "Vision model and extraction correctly linked."
                    }
                }
            }
        ]
    }
    """
    # ----------------------------------------------------------------

    # Step C: Parse and validate the LLM output to ensure Node.js doesn't crash
    try:
        cleaned_output = re.sub(r'```json|```', '', llm_output).strip()
        result_data = json.loads(cleaned_output)
        return result_data
    except json.JSONDecodeError:
        raise RuntimeError(f"LLM did not return valid JSON. Raw output: {llm_output}")


# ==========================================
# 4. CLI EXECUTION & NODE.JS HANDOFF
# ==========================================
if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Insufficient arguments. Requires Tender path and Vendor path."}))
        sys.exit(1)

    tender_file = sys.argv[1]
    vendor_file = sys.argv[2]
    
    try:
        output_data = run_compliance_audit(tender_file, vendor_file)
        # Print ONLY the final JSON to stdout so Node.js can parse it
        print(json.dumps(output_data))
        sys.exit(0)
    except Exception as err:
        print(json.dumps({"error": str(err)}))
        sys.exit(1)