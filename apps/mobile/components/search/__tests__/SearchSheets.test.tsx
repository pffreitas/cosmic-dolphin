import React, { useState } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Modal, ScrollView } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";
import type { SearchScopeV2 } from "@cosmic-dolphin/api-client";
import { SearchSheets } from "../SearchSheets";
import { globalSearchScope } from "@/lib/search-history";
import { colors as mockColors } from "@/constants/theme";

const mockController = {
  apply: jest.fn(), loadFacets: jest.fn(), rememberControl: jest.fn(),
  closePreview: jest.fn(), retry: jest.fn(), draft: jest.fn(),
};
let mockState = {
  intent: { query: "committed words" },
  draft: "unsent words",
  facets: { phase: "ready", collections: [{id:"topic",label:"Research",path:["Parent","Research"]}], tags: Array.from({length:1000},(_,n)=>({id:`tag-${n}`,label:`Tag ${n}`})) },
  preview: undefined,
};
jest.mock("@/contexts/SearchContext",()=>({useNativeSearch:()=>({state:mockState,controller:mockController})}));
jest.mock("@/hooks/useTheme",()=>({useTheme:()=>({colors:mockColors.light})}));
beforeEach(()=>{jest.clearAllMocks();jest.spyOn(AccessibilityInfo,"isReduceMotionEnabled").mockResolvedValue(true);});
afterEach(()=>jest.restoreAllMocks());
function Harness() {
  const [filters,setFilters]=useState<SearchScopeV2|undefined>(globalSearchScope());
  return <SearchSheets filters={filters} setFilters={setFilters} closeFilters={()=>setFilters(undefined)} closePreview={()=>{}} open={()=>{}} />;
}
function inScrollView(node:ReactTestInstance) {
  for(let parent=node.parent;parent;parent=parent.parent) if(parent.type===ScrollView || typeof parent.type==="string" && parent.type.includes("ScrollView")) return true;
  return false;
}
it("keeps actions outside scrolling vocabulary and searches the complete tag set without rendering it initially",async()=>{
  const view=render(<Harness/>);
  expect(view.getAllByRole("button").length).toBeLessThan(20);
  expect(view.queryByText("Tag 999")).toBeNull();
  expect(inScrollView(view.getByLabelText("Apply filters"))).toBe(false);
  expect(inScrollView(view.getByLabelText("Cancel"))).toBe(false);
  fireEvent.press(view.getByLabelText("Tag: All tags"));
  expect(view.getAllByRole("button").length).toBeLessThan(100);
  fireEvent.changeText(view.getByLabelText("Search tags"),"Tag 999");
  await waitFor(()=>expect(view.getByLabelText("Tag 999")).toBeTruthy());
  fireEvent.press(view.getByLabelText("Tag 999"));
  expect(view.getByLabelText("Tag: Tag 999")).toBeTruthy();
  expect(mockController.apply).not.toHaveBeenCalled();
  expect(mockController.draft).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText("Apply filters"));
  expect(mockController.apply).toHaveBeenCalledWith({...globalSearchScope(),tag:"tag-999"});
  expect(view.queryByText("Search filters")).toBeNull();
});
it("keeps all five dimensions, full collection paths and staged edits through native modal Back",()=>{
  const view=render(<Harness/>);
  fireEvent.press(view.getByLabelText("Collection or topic: All collections"));
  fireEvent.press(view.getByLabelText("Parent / Research"));
  expect(view.getByLabelText("Collection or topic: Parent / Research")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Read state: Any read state"));
  fireEvent.press(view.getByLabelText("Unread"));
  fireEvent.press(view.getByLabelText("Saved date: Any time"));
  fireEvent.press(view.getByLabelText("Past month"));
  fireEvent.press(view.getByLabelText("Archive: Including Archive"));
  const modal=view.UNSAFE_getAllByType(Modal).find(node=>node.props.visible)!;
  fireEvent(modal,"requestClose");
  expect(view.getByLabelText("Archive: Including Archive")).toBeTruthy();
  expect(mockController.apply).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText("Apply filters"));
  expect(mockController.apply).toHaveBeenCalledWith({...globalSearchScope(),collectionId:"topic",readStatus:"unread",dateRange:"month"});
});
it("lets Cancel erase staged choices and keeps Apply available while vocabulary loads",()=>{
  mockState={...mockState,facets:{...mockState.facets,phase:"loading"}};
  const view=render(<Harness/>);
  expect(view.getByLabelText("Apply filters").props.accessibilityState.disabled).toBeFalsy();
  fireEvent.press(view.getByLabelText("Read state: Any read state"));
  fireEvent.press(view.getByLabelText("Unread"));
  fireEvent.press(view.getByLabelText("Cancel"));
  expect(mockController.apply).not.toHaveBeenCalled();
  expect(view.queryByText("Search filters")).toBeNull();
  mockState={...mockState,facets:{...mockState.facets,phase:"ready"}};
});
